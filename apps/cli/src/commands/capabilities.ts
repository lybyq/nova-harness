import {
  capabilitySchema,
  type Capability,
  type DesiredState,
  type StateIdentity,
} from '@nova-cbb/harness-contracts';
import { CapabilityManager } from '@nova-cbb/harness-core';
import { directoryChecksum, FileStateStore } from '@nova-cbb/harness-installer';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';
import { access, readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import type { HubClient } from '../hub/hub-client.js';
import { LocalCatalogStore } from '../config/local-catalog.js';
import { createLocalPlan } from './local-state.js';

/** 预览不写 Desired、Plan 或本地目录索引。 */
export interface MutationOptions {
  preview?: boolean | undefined;
}

/** 使用精确 Hub ID、GitLab 定位符或 npm 包名添加能力；本地目录需要显式信任。 */
export async function addCapability(
  identity: StateIdentity,
  specification: string,
  hub: HubClient,
  options: MutationOptions & {
    type?: 'mcp' | 'skill' | 'plugin';
    allowUntrusted?: boolean;
    source?: string | undefined;
    skill?: string | undefined;
    version?: string | undefined;
  } = {},
) {
  let capability: Capability;
  let requested = options.version;
  if (isLocalSpecification(specification)) {
    if (!options.allowUntrusted)
      throw new HarnessError({
        code: 'UNTRUSTED_SOURCE',
        message: '本地目录未进行来源校验',
        hint: '检查内容后显式添加 --allow-untrusted。',
      });
    if (!options.type)
      throw new HarnessError({ code: 'CONFIG_INVALID', message: '本地目录必须指定 --type' });
    capability = await localCapability(specification, options.type);
    if (!options.preview) {
      await new LocalCatalogStore().put(capability);
      process.env.NOVA_ALLOW_LOCAL = 'yes';
    }
  } else {
    const [rawId, pinned] = splitSpecification(specification);
    requested ??= pinned;
    capability =
      rawId.startsWith('npm:') || rawId.startsWith('git:') || /^https?:\/\//.test(rawId)
        ? capabilitySchema.parse(
            await hub.lookup({
              locator: rawId.replace(/^(npm|git):/, ''),
              kind: rawId.startsWith('npm:') ? 'npm' : 'gitlab',
              ...(options.source ? { sourceId: options.source } : {}),
              ...(options.skill ? { skill: options.skill } : {}),
            }),
          )
        : capabilitySchema.parse(await hub.capability(rawId));
  }
  return createLocalPlan(
    identity,
    await managerFor(hub, capability).add(await readDesired(identity), capability.id, requested),
    options.preview,
    capability.source.kind === 'local' && options.preview ? undefined : hub,
  );
}

/** 删除仅解绑当前作用域，参数/凭据保留，共享 Store 交给 prune 回收。 */
export async function removeCapability(
  identity: StateIdentity,
  id: string,
  hub: HubClient,
  options: MutationOptions = {},
) {
  return createLocalPlan(
    identity,
    await managerFor(hub).remove(await readDesired(identity), id),
    options.preview,
    hub,
  );
}
/** 启用/禁用保留版本与配置，并检查活动依赖。 */
export async function setCapabilityEnabled(
  identity: StateIdentity,
  id: string,
  enabled: boolean,
  hub: HubClient,
  options: MutationOptions = {},
) {
  return createLocalPlan(
    identity,
    await managerFor(hub).setEnabled(await readDesired(identity), id, enabled),
    options.preview,
    hub,
  );
}
/** 更新指定能力，并同步覆盖中的固定版本。 */
export async function updateCapability(
  identity: StateIdentity,
  id: string,
  hub: HubClient,
  options: MutationOptions & { version?: string | undefined } = {},
) {
  return createLocalPlan(
    identity,
    await managerFor(hub).update(await readDesired(identity), id, options.version),
    options.preview,
    hub,
  );
}
/** 只读检查指定能力或全部能力的推荐版本。 */
export async function checkUpdates(identity: StateIdentity, hub: HubClient, id?: string) {
  const desired = await readDesired(identity);
  if (id && !desired.capabilities.some((item) => item.id === id))
    throw new HarnessError({ code: 'NOT_FOUND', message: `当前作用域未安装 ${id}` });
  const updates = [];
  for (const current of desired.capabilities.filter((item) => !id || item.id === id)) {
    const capability = await catalogGet(hub, current.id);
    const recommended = capability.versions.find((item) => item.recommended);
    if (recommended && recommended.version !== current.version)
      updates.push({ id: current.id, current: current.version, available: recommended.version });
  }
  return updates;
}
/** 聚合全部更新，验证最终依赖后提交同一事务。 */
export async function updateAllCapabilities(
  identity: StateIdentity,
  hub: HubClient,
  options: MutationOptions = {},
) {
  return createLocalPlan(
    identity,
    await managerFor(hub).update(await readDesired(identity)),
    options.preview,
    hub,
  );
}
/** 展示配置入口、字段说明与必填项，不返回凭据值。 */
export async function capabilityConfiguration(identity: StateIdentity, id: string, hub: HubClient) {
  const current = await readDesired(identity);
  const selected = current.capabilities.find((item) => item.id === id);
  if (!selected) throw new HarnessError({ code: 'NOT_FOUND', message: `当前作用域未安装 ${id}` });
  const capability = await catalogGet(hub, id);
  return {
    id,
    configuration: selected.configuration,
    fields: capability.configuration,
    secretDefinitions: capability.secrets,
    instructions: `harness configure ${id} --file <参数.json>；凭据使用 harness secret set <引用名>`,
  };
}
/** 合并非敏感参数；密码和令牌只允许进入 Secret Store，不得进入快照。 */
export async function configureCapability(
  identity: StateIdentity,
  id: string,
  configuration: Record<string, unknown>,
  hub: HubClient,
  options: MutationOptions = {},
) {
  const current = await readDesired(identity);
  const selected = current.capabilities.find((item) => item.id === id);
  if (!selected) throw new HarnessError({ code: 'NOT_FOUND', message: `当前作用域未安装 ${id}` });
  const capability = await catalogGet(hub, id);
  const next = { ...selected.configuration, ...configuration };
  for (const [key, value] of Object.entries(configuration)) {
    const definition = capability.configuration.find((item) => item.key === key);
    if (capability.secrets.some((item) => item.key === key) || definition?.secret)
      throw new HarnessError({
        code: 'CONFIG_INVALID',
        message: `${key} 是敏感字段，请使用 harness secret set ${key}`,
      });
    if (!definition)
      throw new HarnessError({ code: 'CONFIG_INVALID', message: `${id} 未声明配置字段 ${key}` });
    validateValue(key, value, definition.schema);
  }
  for (const definition of capability.configuration.filter((item) => item.required && !item.secret))
    if (next[definition.key] === undefined || next[definition.key] === '')
      throw new HarnessError({ code: 'CONFIG_INVALID', message: `缺少必填配置 ${definition.key}` });
  selected.configuration = next;
  current.overrides.configuration[id] = next;
  const pin = current.overrides.add.find((item) => item.id === id);
  if (pin) pin.configuration = next;
  current.checksum = checksumOf({ ...current, checksum: undefined });
  return createLocalPlan(identity, current, options.preview, hub);
}
/** 校验支持的 JSON Schema 基础约束；未知约束拒绝，避免假校验。 */
export function validateValue(key: string, value: unknown, schema: Record<string, unknown>): void {
  const supported = new Set([
    'type',
    'enum',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'pattern',
    'title',
    'description',
    'default',
    'examples',
    'format',
  ]);
  for (const property of Object.keys(schema))
    if (!supported.has(property))
      throw new HarnessError({
        code: 'CONFIG_INVALID',
        message: `${key} 的 Schema 约束 ${property} 尚未支持`,
      });
  const type = schema.type;
  const actualType = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (type && (type === 'integer' ? !Number.isInteger(value) : actualType !== type))
    throw new HarnessError({ code: 'CONFIG_INVALID', message: `${key} 类型应为 ${JSON.stringify(type)}` });
  if (
    Array.isArray(schema.enum) &&
    !schema.enum.some((entry) => JSON.stringify(entry) === JSON.stringify(value))
  )
    throw new HarnessError({ code: 'CONFIG_INVALID', message: `${key} 不在允许值中` });
  if (
    typeof value === 'number' &&
    ((typeof schema.minimum === 'number' && value < schema.minimum) ||
      (typeof schema.maximum === 'number' && value > schema.maximum))
  )
    throw new HarnessError({ code: 'CONFIG_INVALID', message: `${key} 超出允许范围` });
  if (
    typeof value === 'string' &&
    ((typeof schema.minLength === 'number' && value.length < schema.minLength) ||
      (typeof schema.maxLength === 'number' && value.length > schema.maxLength) ||
      (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(value)))
  )
    throw new HarnessError({ code: 'CONFIG_INVALID', message: `${key} 格式或长度不正确` });
  if (schema.format === 'uri') {
    try {
      new URL(String(value));
    } catch {
      throw new HarnessError({ code: 'CONFIG_INVALID', message: `${key} 必须是完整 URL` });
    }
  } else if (schema.format !== undefined)
    throw new HarnessError({
      code: 'CONFIG_INVALID',
      message: `${key} 尚不支持 format=${JSON.stringify(schema.format)}`,
    });
}
/** 从本地索引或可信 Hub 读取统一契约。 */
async function catalogGet(hub: HubClient, id: string): Promise<Capability> {
  return (
    (await new LocalCatalogStore().get(id)) ?? capabilitySchema.parse(await hub.capability(id))
  );
}
/** 操作内复用已获取文档，其余依赖仍通过可信目录读取。 */
function managerFor(hub: HubClient, initial?: Capability): CapabilityManager {
  return new CapabilityManager({
    get: async (id) => (initial?.id === id ? initial : catalogGet(hub, id)),
  });
}
/** 未初始化时明确引导，不允许空状态覆盖已有安装。 */
async function readDesired(identity: StateIdentity): Promise<DesiredState> {
  const desired = await new FileStateStore().readDesired(identity);
  if (!desired)
    throw new HarnessError({ code: 'CONFIG_INVALID', message: '请先执行 harness init' });
  return desired;
}
/** npm scope 和 Git URL 的 @ 不是版本分隔符；Git URL 使用 --version。 */
function splitSpecification(value: string): [string, string | undefined] {
  if (/^https?:\/\//.test(value) || value.startsWith('git:')) return [value, undefined];
  const index = value.lastIndexOf('@');
  if (value.startsWith('npm:@') && index === 4) return [value, undefined];
  return index > 0 ? [value.slice(0, index), value.slice(index + 1)] : [value, undefined];
}
/** 识别本地路径，兼容 Windows 驱动器路径。 */
function isLocalSpecification(value: string): boolean {
  return value.startsWith('.') || value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value);
}
/** 本地能力版本按完整目录内容生成，辅助文件变化也会产生新版本。 */
async function localCapability(pathValue: string, type: 'mcp' | 'skill' | 'plugin') {
  const directory = resolve(pathValue);
  const required = type === 'skill' ? 'SKILL.md' : 'package.json';
  if (
    !(await access(resolve(directory, required)).then(
      () => true,
      () => false,
    ))
  )
    throw new HarnessError({ code: 'CONFIG_INVALID', message: `本地目录缺少 ${required}` });
  if (type === 'plugin') {
    const pkg = JSON.parse(await readFile(resolve(directory, required), 'utf8')) as {
      dsh?: unknown;
    };
    if (!pkg.dsh)
      throw new HarnessError({
        code: 'COMPATIBILITY_ERROR',
        message: '插件必须提供 DeepSeek Harness 原生 dsh 声明；不自动转换 Claude 插件',
      });
  }
  const id = basename(directory)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-');
  const checksum = await directoryChecksum(directory);
  return capabilitySchema.parse({
    id,
    type,
    name: id,
    displayName: id,
    description: '用户显式添加的本地能力',
    tags: ['local'],
    categories: [],
    maintainers: [],
    riskLevel: 'high',
    source: { sourceId: 'local-user', kind: 'local', locator: directory },
    versions: [
      {
        version: `0.0.0-local.${checksum.slice(0, 12)}`,
        recommended: true,
        manifestChecksum: checksum,
        dependencies: [],
        conflicts: [],
        runtimeBindings: { 'deepseek-harness': { type } },
      },
    ],
    secrets: [],
    configuration: [],
    sourceMetadata: { local: true, entry: required },
    adminOverrides: {},
  });
}
