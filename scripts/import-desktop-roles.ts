/** 内网默认角色显式迁移工具；默认只校验，--apply 才保存新版本并发布，不在 Hub 启动时覆盖角色。 */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { parse } from 'yaml';
import {
  capabilitySchema,
  roleProfileSchema,
  type Capability,
  type RoleProfile,
} from '@nova-cbb/harness-contracts';
import { flattenRole, resolveCapabilities } from '../packages/core/src/index.js';
import { checksumOf } from '@nova-cbb/harness-shared';
import { createRequire } from 'node:module';
const semverModule: unknown = createRequire(
  new URL('../packages/core/package.json', import.meta.url),
)('semver');
if (
  !semverModule ||
  typeof semverModule !== 'object' ||
  !('gt' in semverModule) ||
  typeof semverModule.gt !== 'function'
)
  throw new Error('ROLE_SEMVER_UNAVAILABLE');
const semver = semverModule as { gt(left: string, right: string): boolean };

/** @param current 已存在角色版本。 @param next 待迁移版本。 @returns 降级一律拒绝；同版本的不可变发布内容在 CLI 内再做校验。 */
export function assertRoleUpgrade(current: string, next: string) {
  if (current !== next && !semver.gt(next, current)) throw new Error('ROLE_VERSION_NOT_NEWER');
}

/** @param templates 新版角色。 @param catalog 权威能力快照。 @param mapping 内网能力 ID 的显式映射。 @returns 按继承顺序排列的准入文档；失败前不会产生写操作。 */
export function prepareDesktopRoles(
  templates: unknown[],
  catalog: Capability[],
  mapping: Record<string, string> = {},
): RoleProfile[] {
  const roles = templates.map((value) => {
    const role = roleProfileSchema.parse(value);
    for (const kind of ['required', 'recommended', 'optional'] as const)
      role.capabilities[kind] = role.capabilities[kind].map((item) => ({
        ...item,
        id: mapping[item.id] ?? item.id,
      }));
    role.capabilities.denied = role.capabilities.denied.map((id) => mapping[id] ?? id);
    return roleProfileSchema.parse(role);
  });
  const byId = new Map(roles.map((role) => [role.metadata.id, role])),
    capabilities = new Map(catalog.map((item) => [item.id, item]));
  if (byId.size !== roles.length) throw new Error('ROLE_DUPLICATE');
  for (const role of roles) {
    const flat = flattenRole(role, { get: (id) => byId.get(id) });
    const ids = [...flat.required, ...flat.recommended, ...flat.optional].map((item) => item.id);
    if (ids.some((id) => !capabilities.has(id)))
      throw new Error(`ROLE_CAPABILITY_MISSING:${role.metadata.id}`);
    const plan = resolveCapabilities(
      flat,
      { get: (id) => capabilities.get(id) },
      { includeOptional: flat.optional.map((item) => item.id) },
    );
    if (
      plan.capabilities.some(
        (item) =>
          !capabilities.get(item.id)?.versions.find((version) => version.version === item.version)
            ?.runtimeBindings['deepseek-harness'],
      )
    )
      throw new Error(`ROLE_BINDING_MISSING:${role.metadata.id}`);
    if (
      flat.permissions.some(
        (rule) =>
          rule.effect !== 'allow' &&
          !(
            rule.effect === 'deny' &&
            rule.resource === '*' &&
            /^tool:[A-Za-z0-9_.*-]+$/.test(rule.action) &&
            Object.keys(rule.conditions).length === 0
          ),
      )
    )
      throw new Error(`ROLE_PERMISSION_UNSUPPORTED:${role.metadata.id}`);
  }
  const ordered: RoleProfile[] = [],
    visited = new Set<string>();
  const visit = (role: RoleProfile) => {
    if (visited.has(role.metadata.id)) return;
    visited.add(role.metadata.id);
    role.extends.forEach((id) => visit(byId.get(id)!));
    ordered.push(role);
  };
  roles.forEach(visit);
  return ordered;
}

/** @returns CLI 先读能力、验证整个继承图，再显式迁移；输出只有 ID/版本，不打印凭据或远端错误体。 */
async function main() {
  const args = process.argv.slice(2);
  const option = (name: string): string => {
    const index = args.indexOf(name),
      value = args[index + 1];
    if (index < 0 || !value || value.startsWith('--')) throw new Error('ROLE_OPTION_REQUIRED');
    return value;
  };
  const hub = args.includes('--hub') ? option('--hub') : process.env.HARNESS_HUB_URL;
  if (!hub || !/^https?:\/\//.test(hub) || !hub.replace(/\/$/, '').endsWith('/api/v1'))
    throw new Error('ROLE_HUB_REQUIRED');
  const base = hub.replace(/\/$/, ''),
    token = process.env.HARNESS_HUB_TOKEN;
  const request = async (path: string, data?: unknown) => {
    const response = await fetch(`${base}/${path}`, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      signal: AbortSignal.timeout(30000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`ROLE_HTTP_${response.status}`);
    const body = await response.text();
    if (Buffer.byteLength(body) > 16 * 1024 * 1024) throw new Error('ROLE_RESPONSE_TOO_LARGE');
    const document: unknown = JSON.parse(body);
    return document;
  };
  const directory = args.includes('--directory')
    ? resolve(option('--directory'))
    : resolve(fileURLToPath(new URL('../manifests/roles', import.meta.url)));
  const templates = await Promise.all(
    (await readdir(directory))
      .filter((name) => name.endsWith('.yaml'))
      .map(async (name) =>
        roleProfileSchema.parse(parse(await readFile(join(directory, name), 'utf8'))),
      ),
  );
  const rawMapping: unknown = args.includes('--mapping')
    ? JSON.parse(await readFile(resolve(option('--mapping')), 'utf8'))
    : {};
  if (!rawMapping || typeof rawMapping !== 'object' || Array.isArray(rawMapping))
    throw new Error('ROLE_MAPPING_INVALID');
  const mapping = Object.fromEntries(
    Object.entries(rawMapping).map(([key, value]) => {
      if (typeof value !== 'string') throw new Error('ROLE_MAPPING_INVALID');
      return [key, value];
    }),
  );
  if (args.includes('--version'))
    for (const role of templates) role.metadata.version = option('--version');
  const ids = new Set<string>(
    templates.flatMap((value) => {
      const role = roleProfileSchema.parse(value);
      return [
        ...role.capabilities.required,
        ...role.capabilities.recommended,
        ...role.capabilities.optional,
      ].map((item) => mapping[item.id] ?? item.id);
    }),
  );
  const catalog: Capability[] = [];
  for (const id of ids) {
    const capability = capabilitySchema.parse(
      await request(`capabilities/${encodeURIComponent(id)}`),
    );
    catalog.push(capability);
    for (const dependency of capability.versions.flatMap((version) => version.dependencies))
      if (!ids.has(dependency.id)) ids.add(dependency.id);
    if (ids.size > 2000) throw new Error('ROLE_CATALOG_TOO_LARGE');
  }
  const prepared = prepareDesktopRoles(templates, catalog, mapping);
  const rows: unknown = await request('roles');
  if (!Array.isArray(rows)) throw new Error('ROLE_RESPONSE_INVALID');
  const published = new Set<string>();
  // 所有版本校验先于第一个写操作，防止默认模板降级或覆盖内网已发布的自定义内容。
  for (const role of prepared) {
    const row: unknown = rows.find(
      (item: unknown) =>
        item && typeof item === 'object' && 'id' in item && item.id === role.metadata.id,
    );
    const latest: unknown =
      row && typeof row === 'object' && 'versions' in row && Array.isArray(row.versions)
        ? row.versions[0]
        : undefined;
    if (!latest) continue;
    if (
      typeof latest !== 'object' ||
      !('document' in latest) ||
      !('published' in latest) ||
      typeof latest.published !== 'boolean'
    )
      throw new Error('ROLE_RESPONSE_INVALID');
    const current = roleProfileSchema.parse(latest.document);
    assertRoleUpgrade(current.metadata.version, role.metadata.version);
    if (latest.published && current.metadata.version === role.metadata.version) {
      if (checksumOf(current) !== checksumOf(role))
        throw new Error('ROLE_PUBLISHED_VERSION_CHANGED');
      published.add(role.metadata.id);
    }
  }
  console.log(
    JSON.stringify(
      {
        mode: args.includes('--apply') ? 'apply' : 'dry-run',
        roles: prepared.map((role) => ({ id: role.metadata.id, version: role.metadata.version })),
      },
      null,
      2,
    ),
  );
  if (!args.includes('--apply')) return;
  for (const role of prepared) {
    if (published.has(role.metadata.id)) continue;
    await request('roles', role);
    const latest = roleProfileSchema.parse(await request(`roles/${role.metadata.id}`));
    if (checksumOf(latest) !== checksumOf(role)) throw new Error('ROLE_CONCURRENT_CHANGE');
    await request(`roles/${role.metadata.id}/publish`, {
      expectedVersion: role.metadata.version,
      expectedChecksum: checksumOf(role),
    });
    console.log(JSON.stringify({ published: role.metadata.id, version: role.metadata.version }));
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(
      error instanceof Error && /^ROLE_[A-Z0-9_:.-]+$/.test(error.message)
        ? error.message
        : 'ROLE_MIGRATION_FAILED',
    );
    process.exitCode = 1;
  });
