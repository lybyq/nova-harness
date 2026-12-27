import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  identifierSchema,
  workDesignSchema,
  workPlanSchema,
  type WorkDesignRow,
  type WorkDesignRelease,
  type WorkDesignPreview,
} from '@nova-cbb/harness-contracts';
import { HarnessError, checksumOf } from '@nova-cbb/harness-shared';
import { Prisma, type WorkDesign } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { compileDesign, describeRole } from './compiler.js';
import { activePlans, catalogStamp, sourcesFor } from './sources.js';

const revision = z.number().int().min(0);
const draft = z.strictObject({ document: workDesignSchema, expectedRevision: revision });
const publication = z.strictObject({
  expectedRevision: revision.min(1),
  expectedChecksum: z.string().regex(/^[a-f0-9]{64}$/),
});
const preview = z.strictObject({ document: workDesignSchema });
const consistent = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };
const fieldLabels: Record<string, string> = {
  id: '编号',
  kind: '类型',
  name: '名称',
  version: '版本',
  roleId: '角色',
  entrySkill: '入口技能',
  reviewer: '审批人',
  instructions: '执行说明',
  output: '产出',
  nodes: '场景节点',
  steps: '执行步骤',
  deliverable: '交付物',
  scenarioId: '关联场景',
  maxRetries: '最大重试次数',
  timeoutMinutes: '超时分钟数',
  maxTurns: '最大轮次',
};

function invalid(issues: string[]) {
  return new HarnessError({
    code: 'CONFIG_INVALID',
    message: issues.join(' / '),
    details: { issues },
  });
}

function errors(error: z.ZodError) {
  return error.issues.slice(0, 8).map((item) => {
    const path = item.path
      .filter((key) => key !== 'document')
      .map((key) =>
        typeof key === 'number' ? String(key + 1) : (fieldLabels[String(key)] ?? String(key)),
      )
      .join(' · ');
    return `${path || '设计内容'} 格式不符（${item.message}）`;
  });
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw invalid(errors(result.error));
  return result.data;
}

function toRow(row: WorkDesign): WorkDesignRow {
  return {
    document: workDesignSchema.parse(row.document),
    revision: row.revision,
    publishedVersion: row.publishedVersion,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function stale(): never {
  throw new ConflictException({
    code: 'PLAN_STALE',
    message: '记录或依赖已变化，请刷新并重新预检，再确认发布。',
  });
}

/** 草稿编辑与发布均按工作设计 ID 和读取时版本比较后写入。 */
@Injectable()
export class DesignsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(): Promise<WorkDesignRow[]> {
    const rows = await this.prisma.workDesign.findMany({
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toRow);
  }

  async role(id: string) {
    parse(identifierSchema, id);
    return this.prisma.$transaction(
      async (tx) => describeRole(id, await sourcesFor(tx)),
      consistent,
    );
  }

  async preview(input: unknown): Promise<WorkDesignPreview> {
    const request = preview.safeParse(input);
    if (!request.success) return { valid: false, issues: errors(request.error), warnings: [] };
    const { document } = request.data;
    return this.prisma.$transaction(
      async (tx) => compileDesign(document, await sourcesFor(tx, document)),
      consistent,
    );
  }

  async save(id: string, input: unknown): Promise<WorkDesignRow> {
    const { document, expectedRevision } = parse(draft, input);
    if (id !== document.id) throw invalid(['保存地址与设计编号不一致']);
    return this.write(async (tx) => {
      const existing =
        expectedRevision &&
        (await tx.workDesignRelease.findUnique({
          where: { designId_version: { designId: id, version: document.version } },
          select: { document: true },
        }));
      if (existing && checksumOf(existing.document) !== checksumOf(document))
        throw new ConflictException('此版本已发布，请提升版本号后再保存。');
      const row =
        expectedRevision === 0
          ? await tx.workDesign.create({ data: { id, kind: document.kind, document } })
          : await tx.workDesign.update({
              where: { id, revision: expectedRevision, kind: document.kind },
              data: { document, revision: { increment: 1 } },
            });
      await tx.adminAuditLog.create({
        data: {
          actorId: 'hub-admin',
          resourceType: 'work-design',
          resourceId: id,
          action: 'design.save',
          after: { revision: row.revision, version: document.version, kind: document.kind },
        },
      });
      return toRow(row);
    });
  }

  async publish(id: string, input: unknown): Promise<WorkDesignRow> {
    parse(identifierSchema, id);
    const { expectedRevision, expectedChecksum } = parse(publication, input);
    return this.write(async (tx) => {
      const row = await tx.workDesign.findUnique({ where: { id } });
      if (!row) throw new HarnessError({ code: 'NOT_FOUND', message: `未找到设计 ${id}` });
      if (row.revision !== expectedRevision) stale();
      const document = workDesignSchema.parse(row.document);
      const { plan, issues } = compileDesign(document, await sourcesFor(tx, document));
      if (!plan)
        throw new UnprocessableEntityException({
          code: 'CONFIG_INVALID',
          message: issues.join(' / '),
          issues,
        });
      if (expectedChecksum !== plan.checksum) stale();
      const updated = await tx.workDesign.update({
        where: { id, revision: expectedRevision },
        data: { publishedVersion: plan.version, revision: { increment: 1 } },
      });
      await tx.workDesignRelease.create({
        data: { designId: id, version: plan.version, document, plan, checksum: plan.checksum },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: 'hub-admin',
          resourceType: 'work-design',
          resourceId: id,
          action: 'design.publish',
          before: { version: row.publishedVersion },
          after: { version: plan.version, revision: updated.revision, checksum: plan.checksum },
        },
      });
      return toRow(updated);
    }, true);
  }

  async history(id: string): Promise<WorkDesignRelease[]> {
    parse(identifierSchema, id);
    const records = await this.prisma.workDesignRelease.findMany({
      where: { designId: id },
      orderBy: { publishedAt: 'desc' },
    });
    return records.map((item) => ({
      version: item.version,
      checksum: item.checksum,
      publishedAt: item.publishedAt.toISOString(),
      document: workDesignSchema.parse(item.document),
      plan: workPlanSchema.parse(item.plan),
    }));
  }

  async catalog(known?: string) {
    return this.prisma.$transaction(async (tx) => {
      const { revision, published } = await catalogStamp(tx);
      if (known === revision) return { revision, unchanged: true, plans: [], blocked: [] };
      return { revision, ...(await activePlans(tx, published)) };
    }, consistent);
  }

  private async write<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
    publishing = false,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002' && publishing) {
          throw new ConflictException({
            code: 'VERSION_EXISTS',
            message: '此版本已发布，请更新版本号后重新保存。',
          });
        }
        if (['P2002', 'P2034', 'P2025'].includes(error.code)) stale();
      }
      throw error;
    }
  }
}
