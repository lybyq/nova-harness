import { Injectable } from '@nestjs/common';
import type { CapabilityType, Prisma } from '@prisma/client';
import { capabilitySchema } from '@nova-cbb/harness-contracts';
import { HarnessError } from '@nova-cbb/harness-shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CatalogQueryDto } from './catalog-query.dto.js';
import type { CatalogLookupDto } from './catalog-lookup.dto.js';

/** Catalog 查询服务：负责分页过滤并把 Prisma 行还原成公共 Capability 契约。 */
@Injectable()
/** Catalog 查询服务，负责分页过滤并把 Prisma 行还原成公共 Capability 契约。 */
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** 使用完整来源坐标精确匹配，歧义时返回候选 ID，不任意安装搜索结果。 */
  async lookup(query: CatalogLookupDto) {
    const locator =
      query.kind === 'gitlab'
        ? query.locator.replace(/\/$/, '').replace(/\.git$/, '')
        : query.locator;
    const rows = await this.prisma.capability.findMany({
      where: { deletedAt: null, ...(query.sourceId ? { sourceId: query.sourceId } : {}) },
      include: { versions: { where: { deletedAt: null }, orderBy: { version: 'desc' } } },
    });
    const matches = rows
      .map((row) => capabilitySchema.parse(toApiCapability(row)))
      .filter((item) => {
        if (item.source.kind !== query.kind) return false;
        const webUrl = item.sourceMetadata.webUrl;
        const locations = [
          item.source.locator,
          item.source.packageName,
          typeof webUrl === 'string' ? webUrl : undefined,
        ].filter((value): value is string => Boolean(value));
        const found = locations.some(
          (value) =>
            (query.kind === 'gitlab' ? value.replace(/\/$/, '').replace(/\.git$/, '') : value) ===
            locator,
        );
        return (
          found &&
          (!query.skill ||
            item.id === query.skill ||
            item.name === query.skill ||
            item.versions.some(
              (version) => version.artifact?.entryPath === `${query.skill}/SKILL.md`,
            ))
        );
      });
    if (!matches.length)
      throw new HarnessError({
        code: 'NOT_FOUND',
        message: `Hub 尚未同步该来源：${locator}`,
        hint: '执行 harness hub sync，或直接使用能力 ID。',
      });
    if (matches.length > 1)
      throw new HarnessError({
        code: 'PLAN_CONFLICT',
        message: '来源匹配多个能力，请指定 --source/--skill 或直接使用能力 ID',
        details: {
          candidates: matches.map((item) => ({ id: item.id, sourceId: item.source.sourceId })),
        },
      });
    return matches[0]!;
  }

  /**
   * 查询已同步目录；历史审核状态不影响发现、排序或安装资格。
   * @param query 搜索、类型、角色、标签、Runtime 和分页条件。
   * @returns 不含目录状态的分页能力数据。
   */
  async list(query: CatalogQueryDto) {
    const roleIds = query.role ? await this.roleCapabilityIds(query.role) : undefined;
    const where: Prisma.CapabilityWhereInput = {
      deletedAt: null,
      ...(roleIds ? { id: { in: roleIds } } : {}),
      ...(query.tag ? { tags: { array_contains: query.tag } } : {}),
      ...(query.type ? { type: query.type.replace('-', '_').toUpperCase() as CapabilityType } : {}),
      ...(query.q
        ? {
            OR: [
              { id: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
              { displayName: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.capability.count({ where }),
      this.prisma.capability.findMany({
        where,
        include: {
          versions: {
            where: { deletedAt: null },
            orderBy: [{ recommended: 'desc' }, { version: 'desc' }],
          },
        },
        orderBy: [{ displayName: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    const mapped = data
      .map(toApiCapability)
      .filter((capability) => (query.runtime ? supportsRuntime(capability, query.runtime) : true));
    return {
      data: mapped,
      total: query.runtime ? mapped.length : total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** 从角色最新发布文档提取直接声明的能力 ID，供 Catalog 组合筛选。 */
  private async roleCapabilityIds(id: string): Promise<string[]> {
    const role = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: { where: { published: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const document = role?.versions[0]?.document;
    if (!isRecord(document) || !isRecord(document.capabilities)) return [];
    const capabilities = document.capabilities;
    return ['required', 'recommended', 'optional'].flatMap((level) => {
      const entries = capabilities[level];
      return Array.isArray(entries)
        ? entries.flatMap((item) =>
            isRecord(item) && typeof item.id === 'string' ? [item.id] : [],
          )
        : [];
    });
  }

  /**
   * 读取未移除能力的公开数据，不执行发布审批。
   * @param id 能力唯一标识。
   * @returns 包含可用版本、配置声明和来源的能力数据。
   */
  async get(id: string) {
    const capability = await this.prisma.capability.findFirst({
      where: { id, deletedAt: null },
      include: { versions: { where: { deletedAt: null }, orderBy: { version: 'desc' } } },
    });
    if (!capability) {
      throw new HarnessError({ code: 'NOT_FOUND', message: `Capability ${id} was not found` });
    }
    return toApiCapability(capability);
  }

  async versions(id: string) {
    await this.get(id);
    return this.prisma.capabilityVersion.findMany({
      where: { capabilityId: id, deletedAt: null },
      orderBy: [{ recommended: 'desc' }, { version: 'desc' }],
    });
  }

  async dependencies(id: string) {
    const { versions } = await this.get(id);
    return versions.map((version) => ({
      ...version,
      dependencies:
        'dependencies' in version && Array.isArray(version.dependencies)
          ? version.dependencies
          : [],
    }));
  }

  async compatibility(id: string) {
    const { versions } = await this.get(id);
    return versions.map((version) => ({
      version: version.version,
      runtimeBindings:
        'runtimeBindings' in version && isRecord(version.runtimeBindings)
          ? version.runtimeBindings
          : {},
    }));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 把来源事实 + Admin 覆盖层的 effectiveData 与独立版本治理表重新组合为公共契约。
 * 不直接暴露 Prisma 行，避免 CLI 收到缺少 `source/secrets/configuration` 的半成品对象。
 */
export function toApiCapability(capability: {
  type: string;
  riskLevel: string;
  effectiveData?: unknown;
  versions?: unknown;
  sourceId?: unknown;
  sourceLocator?: unknown;
  [key: string]: unknown;
}) {
  // 公共契约剥离旧目录状态，包括旧 effectiveData 与覆盖层中的遗留字段。
  const effective = capabilitySchema.omit({ versions: true }).parse(capability.effectiveData);
  const versions = Array.isArray(capability.versions)
    ? capability.versions.flatMap((row) => {
        if (!isRecord(row)) return [];
        const metadata = isRecord(row.metadata) ? row.metadata : {};
        return [
          {
            ...metadata,
            version: row.version,
            recommended: row.recommended,
            ...(typeof row.commitSha === 'string' ? { commitSha: row.commitSha } : {}),
            ...(typeof row.integrity === 'string' ? { integrity: row.integrity } : {}),
            ...(typeof row.archiveSha256 === 'string' ? { archiveSha256: row.archiveSha256 } : {}),
            manifestChecksum: row.manifestChecksum,
          },
        ];
      })
    : [];
  return {
    ...effective,
    versions,
    sourceId: capability.sourceId,
    sourceLocator: capability.sourceLocator,
    createdAt: capability.createdAt,
    updatedAt: capability.updatedAt,
    type: capability.type.toLowerCase(),
    riskLevel: capability.riskLevel.toLowerCase(),
  };
}

/** 判断任一可用版本是否声明目标 Runtime binding。 */
function supportsRuntime(capability: Record<string, unknown>, runtime: string): boolean {
  if (!Array.isArray(capability.versions)) return false;
  return capability.versions.some((version) => {
    if (!isRecord(version)) return false;
    return isRecord(version.runtimeBindings) && Object.hasOwn(version.runtimeBindings, runtime);
  });
}
