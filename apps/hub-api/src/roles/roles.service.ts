import { Injectable, Inject } from '@nestjs/common';
import { roleProfileSchema, type RoleProfile } from '@nova-cbb/harness-contracts';
import { flattenRole, resolveCapabilities } from '@nova-cbb/harness-core';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { governedCatalog } from '../catalog/governed.js';

/** 角色草稿、不可变版本、联合校验与发布服务；历史 RoleVersion 不物理覆盖。 */
@Injectable()
/** 角色草稿、版本、联合校验与发布服务；历史 RoleVersion 永不物理覆盖。 */
export class RolesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** 安装视图只列已发布版本；管理视图仍展示最新草稿，不因草稿遮蔽可用版本。 */
  async list(publishedOnly = false) {
    const rows = await this.prisma.role.findMany({
      where: {
        deletedAt: null,
        ...(publishedOnly ? { versions: { some: { published: true } } } : {}),
      },
      include: {
        versions: {
          ...(publishedOnly ? { where: { published: true } } : {}),
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { displayName: 'asc' },
    });
    if (!publishedOnly) return rows;
    return rows.map((row) => {
      const profile = roleProfileSchema.parse(row.versions[0]?.document);
      return {
        ...row,
        displayName: profile.metadata.displayName,
        description: profile.metadata.description,
      };
    });
  }

  /** 读取角色；解析安装时可要求只接受已发布版本，管理端编辑则读取最新版本。 */
  async get(id: string, publishedOnly = false): Promise<RoleProfile> {
    const role = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: {
          ...(publishedOnly ? { where: { published: true } } : {}),
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!role?.versions[0])
      throw new HarnessError({
        code: 'NOT_FOUND',
        message: `${publishedOnly ? 'Published role' : 'Role'} ${id} was not found`,
      });
    return roleProfileSchema.parse(role.versions[0].document);
  }

  async save(value: unknown): Promise<RoleProfile> {
    const document = roleProfileSchema.parse(value);
    const { expectedRowVersion } = z
      .object({ expectedRowVersion: z.number().int().nonnegative().optional() })
      .parse(value);
    try {
      await this.prisma.$transaction(
        async (transaction) => {
          const version = await transaction.roleVersion.findUnique({
            where: {
              roleId_version: { roleId: document.metadata.id, version: document.metadata.version },
            },
          });
          if (version?.published && version.checksum !== checksumOf(document))
            throw new HarnessError({
              code: 'PLAN_CONFLICT',
              message: `角色 ${document.metadata.id}@${document.metadata.version} 已发布，修改时必须升级版本号`,
            });
          const { id, displayName, description } = document.metadata;
          const create = { id, displayName, description };
          const update = {
            displayName,
            description,
            deletedAt: null,
            rowVersion: { increment: 1 },
          };
          if (expectedRowVersion === undefined) {
            await transaction.role.upsert({ where: { id }, create, update });
          } else if (expectedRowVersion === 0) {
            await transaction.role.create({ data: create });
          } else {
            await transaction.role.update({
              where: { id, rowVersion: expectedRowVersion, deletedAt: null },
              data: update,
            });
          }
          await transaction.roleVersion.upsert({
            where: {
              roleId_version: { roleId: document.metadata.id, version: document.metadata.version },
            },
            create: {
              roleId: document.metadata.id,
              version: document.metadata.version,
              document: toJson(document),
              checksum: checksumOf(document),
            },
            update: { document: toJson(document), checksum: checksumOf(document) },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      handleConcurrentEdit(error);
    }
    return document;
  }

  /**
   * 联合校验角色契约、继承图、依赖版本和冲突声明。
   * 校验不会保存草稿；可预期的领域冲突以结构化结果返回，便于 Admin 就地展示。
   */
  async validate(value: unknown): Promise<{
    valid: boolean;
    missingCapabilities: string[];
    conflicts: Array<{ code: string; message: string; details?: unknown }>;
    installationOrder: string[];
    warnings: string[];
  }> {
    const document = roleProfileSchema.parse(value);
    const [roleRows, catalog] = await Promise.all([
      this.prisma.role.findMany({
        where: { deletedAt: null },
        include: {
          versions: { where: { published: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      governedCatalog(this.prisma),
    ]);
    const roles = new Map<string, RoleProfile>([[document.metadata.id, document]]);
    for (const row of roleRows) {
      const parsed = roleProfileSchema.safeParse(row.versions[0]?.document);
      if (parsed.success && !roles.has(parsed.data.metadata.id))
        roles.set(parsed.data.metadata.id, parsed.data);
    }
    const directIds = [
      ...document.capabilities.required,
      ...document.capabilities.recommended,
      ...document.capabilities.optional,
    ].map((item) => item.id);
    const missingCapabilities = directIds.filter((id) => !catalog.has(id));
    try {
      const role = flattenRole(document, { get: (id) => roles.get(id) });
      const result = resolveCapabilities(role, { get: (id) => catalog.get(id) });
      return {
        valid: missingCapabilities.length === 0,
        missingCapabilities,
        conflicts: [],
        installationOrder: result.installationOrder,
        warnings: result.warnings,
      };
    } catch (error) {
      if (error instanceof HarnessError)
        return {
          valid: false,
          missingCapabilities,
          conflicts: [{ code: error.code, message: error.message, details: error.details }],
          installationOrder: [],
          warnings: [],
        };
      throw error;
    }
  }

  /** 显式发布不是审批；迁移客户端可锁定版本/校验和，避免发布并发编辑的新草稿。 */
  async publish(id: string, expected?: unknown): Promise<RoleProfile> {
    const role = await this.prisma.role.findFirst({
      where: { id, deletedAt: null },
      include: { versions: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const latest = role?.versions[0];
    if (!role || !latest)
      throw new HarnessError({ code: 'NOT_FOUND', message: `Role ${id} was not found` });
    const validation = await this.validate(latest.document);
    if (!validation.valid)
      throw new HarnessError({
        code: 'CONFIG_INVALID',
        message: `Role ${id} failed validation and cannot be published`,
        details: { validation },
      });
    if (expected !== undefined && expected !== null) {
      if (typeof expected !== 'object' || Array.isArray(expected))
        throw new HarnessError({
          code: 'CONFIG_INVALID',
          message: 'Invalid role publication expectation',
        });
      if (
        ('expectedVersion' in expected && expected.expectedVersion !== latest.version) ||
        ('expectedRowVersion' in expected && expected.expectedRowVersion !== role.rowVersion) ||
        ('expectedChecksum' in expected && expected.expectedChecksum !== latest.checksum)
      )
        throw new HarnessError({ code: 'PLAN_STALE', message: 'Role changed after validation' });
    }
    try {
      await this.prisma.$transaction([
        this.prisma.roleVersion.update({
          where: { id: latest.id, checksum: latest.checksum },
          data: { published: true },
        }),
        this.prisma.role.update({
          where: { id, rowVersion: role.rowVersion, deletedAt: null },
          data: { published: true, rowVersion: { increment: 1 } },
        }),
      ]);
    } catch (error) {
      handleConcurrentEdit(error);
    }
    return roleProfileSchema.parse(latest.document);
  }
}

function handleConcurrentEdit(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2002', 'P2025', 'P2034'].includes(error.code)
  ) {
    throw new HarnessError({
      code: 'PLAN_STALE',
      message: '角色已被其他人修改，请刷新后核对再保存。',
    });
  }
  throw error;
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
