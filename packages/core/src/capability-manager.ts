import type { Capability, DesiredState } from '@nova-cbb/harness-contracts';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';
import { resolveCapabilities } from './resolver.js';
import semver from 'semver';

/** CLI 与桌面端共用的目录读取接口；不允许绕过可信 Hub 随意下载来源。 */
export interface CapabilityCatalog {
  get(id: string): Promise<Capability>;
}

/** 不写磁盘的能力生命周期服务；调用方负责预览、事务提交和凭据存储。 */
export class CapabilityManager {
  constructor(private readonly catalog: CapabilityCatalog) {}

  /** 安装或升级精确版本，保留参数、禁用状态与角色必选约束，并重新解析依赖。 */
  async add(current: DesiredState, id: string, requested?: string): Promise<DesiredState> {
    const capability = await this.catalog.get(id);
    const version = requested
      ? capability.versions.find((item) => item.version === requested)
      : (capability.versions.find((item) => item.recommended) ?? capability.versions[0]);
    if (!version)
      throw new HarnessError({
        code: 'NOT_FOUND',
        message: `${id} 没有匹配版本：${requested ?? '推荐版本'}`,
      });
    const before = current.capabilities.find((item) => item.id === id);
    const configuration = before?.configuration ?? current.overrides.configuration[id] ?? {};
    const next = structuredClone(current);
    next.capabilities = [
      ...next.capabilities.filter((item) => item.id !== id),
      {
        id,
        version: version.version,
        reason: before?.reason ?? ['user:add'],
        enabled: before?.enabled ?? true,
        configuration,
      },
    ];
    next.overrides.add = [
      ...next.overrides.add.filter((item) => item.id !== id),
      { id, range: version.version, reason: 'user:add', configuration },
    ];
    next.overrides.remove = next.overrides.remove.filter((item) => item !== id);
    return this.resolve(next);
  }

  /** 从当前作用域解绑；必选能力和仍被依赖的能力禁止删除，不删除远端包或凭据。 */
  async remove(current: DesiredState, id: string): Promise<DesiredState> {
    this.assertInstalled(current, id);
    const target = current.capabilities.find((item) => item.id === id)!;
    if (target.reason.some((reason) => reason.includes(':required')))
      throw new HarnessError({
        code: 'PLAN_CONFLICT',
        message: `${id} 是角色必选能力，请先修改或切换角色`,
      });
    await this.assertNotRequiredBy(current, id);
    const next = structuredClone(current);
    // 参数保留到覆盖配置，后续重新安装仍可恢复；Secret 从来不进入此对象。
    next.overrides.configuration[id] = target.configuration;
    next.capabilities = next.capabilities.filter((item) => item.id !== id);
    next.overrides.add = next.overrides.add.filter((item) => item.id !== id);
    next.overrides.remove = [...new Set([...next.overrides.remove, id])];
    next.overrides.disable = next.overrides.disable.filter((item) => item !== id);
    return this.seal(next);
  }

  /** 禁用只改变加载状态，不卸载版本、清空参数或删除 Secret。 */
  async setEnabled(current: DesiredState, id: string, enabled: boolean): Promise<DesiredState> {
    this.assertInstalled(current, id);
    if (!enabled) await this.assertNotRequiredBy(current, id, true);
    const next = structuredClone(current);
    next.capabilities = next.capabilities.map((item) =>
      item.id === id ? { ...item, enabled } : item,
    );
    next.overrides.disable = enabled
      ? next.overrides.disable.filter((item) => item !== id)
      : [...new Set([...next.overrides.disable, id])];
    if (enabled) {
      const capability = await this.catalog.get(id);
      const version = capability.versions.find(
        (item) => item.version === next.capabilities.find((entry) => entry.id === id)?.version,
      );
      const unavailable = version?.dependencies.find(
        (dependency) =>
          !dependency.optional &&
          !next.capabilities.some((item) => item.id === dependency.id && item.enabled),
      );
      if (unavailable)
        throw new HarnessError({
          code: 'PLAN_CONFLICT',
          message: `请先启用依赖 ${unavailable.id}`,
        });
    }
    return this.seal(next);
  }

  /** 更新指定能力或全部能力，一次性解析最终依赖，避免中间版本造成假冲突。 */
  async update(current: DesiredState, id?: string, requested?: string): Promise<DesiredState> {
    if (id) this.assertInstalled(current, id);
    const next = structuredClone(current);
    for (const item of next.capabilities) {
      if (id && item.id !== id) continue;
      const capability = await this.catalog.get(item.id);
      const version = requested
        ? capability.versions.find((entry) => entry.version === requested)
        : capability.versions.find((entry) => entry.recommended);
      if (!version) {
        if (id) throw new HarnessError({ code: 'NOT_FOUND', message: `${item.id} 没有匹配版本` });
        continue;
      }
      item.version = version.version;
      const pin = next.overrides.add.find((entry) => entry.id === item.id);
      if (pin) pin.range = version.version;
      else if (id || !item.reason.some((reason) => reason.startsWith('dependency:')))
        next.overrides.add.push({
          id: item.id,
          range: version.version,
          reason: 'user:update',
          configuration: item.configuration,
        });
    }
    return this.resolve(next);
  }

  /** 重新计算完整依赖和冲突；只固定直接能力，依赖按新版本声明选择。 */
  private async resolve(next: DesiredState): Promise<DesiredState> {
    const direct = next.capabilities.filter(
      (item) =>
        !item.reason.some((reason) => reason.startsWith('dependency:')) ||
        next.overrides.add.some((entry) => entry.id === item.id),
    );
    const catalog = new Map<string, Capability>();
    const visited = new Set<string>();
    const visit = async (id: string, range: string): Promise<void> => {
      const item = catalog.get(id) ?? (await this.catalog.get(id));
      catalog.set(id, item);
      const matching = item.versions.filter((version) =>
        semver.valid(version.version)
          ? semver.satisfies(version.version, range, { includePrerelease: true })
          : range === '*' || range === version.version,
      );
      const version =
        matching.find((entry) => entry.recommended) ??
        matching.sort((a, b) =>
          semver.valid(a.version) && semver.valid(b.version)
            ? semver.rcompare(a.version, b.version)
            : b.version.localeCompare(a.version),
        )[0];
      if (!version || visited.has(`${id}@${version.version}`)) return;
      visited.add(`${id}@${version.version}`);
      for (const dependency of version.dependencies.filter((entry) => !entry.optional))
        await visit(dependency.id, dependency.range);
    };
    for (const item of direct) await visit(item.id, item.version);
    const result = resolveCapabilities(
      {
        id: next.roleId,
        version: next.roleVersion,
        runtimeId: next.identity.runtimeId,
        required: [],
        recommended: direct.map((item) => ({
          id: item.id,
          range: item.version,
          reason: 'user:resolved',
          configuration: item.configuration,
        })),
        optional: [],
        denied: next.overrides.remove,
        permissions: next.permissions,
        defaults: {},
      },
      catalog,
      { disabled: next.overrides.disable },
    );
    next.capabilities = result.capabilities.map((item) => {
      const previous = next.capabilities.find((entry) => entry.id === item.id);
      return {
        ...item,
        reason: direct.some((entry) => entry.id === item.id) ? previous!.reason : item.reason,
        enabled: previous?.enabled ?? item.enabled,
        configuration:
          previous?.configuration ?? next.overrides.configuration[item.id] ?? item.configuration,
      };
    });
    for (const item of next.capabilities.filter((entry) => entry.enabled)) {
      const version = catalog
        .get(item.id)
        ?.versions.find((entry) => entry.version === item.version);
      const disabledDependency = version?.dependencies.find(
        (dependency) =>
          !dependency.optional &&
          next.capabilities.some((entry) => entry.id === dependency.id && !entry.enabled),
      );
      if (disabledDependency)
        throw new HarnessError({
          code: 'PLAN_CONFLICT',
          message: `${item.id} 的依赖 ${disabledDependency.id} 已禁用，请先启用依赖`,
        });
    }
    return this.seal(next);
  }

  /** 判断活动依赖是否需要目标能力，防止卸载后留下不可工作的组合。 */
  private async assertNotRequiredBy(
    current: DesiredState,
    id: string,
    activeOnly = false,
  ): Promise<void> {
    for (const item of current.capabilities) {
      if (item.id === id || (activeOnly && !item.enabled)) continue;
      const capability = await this.catalog.get(item.id);
      const version = capability.versions.find((entry) => entry.version === item.version);
      if (version?.dependencies.some((entry) => entry.id === id && !entry.optional))
        throw new HarnessError({
          code: 'PLAN_CONFLICT',
          message: `${item.id} 依赖 ${id}，请先移除或禁用依赖方`,
        });
    }
  }

  /** 必须已在当前作用域安装，避免拼写错误被静默当作成功。 */
  private assertInstalled(current: DesiredState, id: string): void {
    if (!current.capabilities.some((item) => item.id === id))
      throw new HarnessError({ code: 'NOT_FOUND', message: `当前作用域未安装 ${id}` });
  }

  /** 对用户意图重新签名，供 Plan 防漂移校验使用。 */
  private seal(next: DesiredState): DesiredState {
    return { ...next, checksum: checksumOf({ ...next, checksum: undefined }) };
  }
}
