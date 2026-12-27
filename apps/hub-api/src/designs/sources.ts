import {
  roleProfileSchema,
  workDesignSchema,
  workPlanSchema,
  type RoleProfile,
  type WorkDesign,
  type WorkPlan,
} from '@nova-cbb/harness-contracts';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';
import type { Prisma } from '@prisma/client';
import { governedCatalog } from '../catalog/governed.js';
import { compileDesign, type DesignSources } from './compiler.js';

type Tx = Prisma.TransactionClient;
type Pointer = { designId: string; version: string };
type Released = { document: WorkDesign; plan: WorkPlan };

/** 对比不可变发布指针与源数据锁。轮询命中时不传输配置正文或依赖文档。 */
export async function catalogStamp(tx: Tx) {
  const published = await pointers(tx);
  const roles = await tx.role.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      versions: {
        where: { published: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { checksum: true, version: true },
      },
    },
    orderBy: { id: 'asc' },
  });
  const capabilities = await tx.capability.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      rowVersion: true,
      versions: {
        where: { deletedAt: null },
        select: { id: true, rowVersion: true, recommended: true },
        orderBy: { id: 'asc' },
      },
    },
    orderBy: { id: 'asc' },
  });
  return { published, revision: checksumOf({ published, roles, capabilities }) };
}

async function pointers(tx: Tx, ids?: string[]): Promise<Pointer[]> {
  const items = await tx.workDesign.findMany({
    where: { publishedVersion: { not: null }, ...(ids ? { id: { in: ids } } : {}) },
    orderBy: { id: 'asc' },
    select: { id: true, publishedVersion: true },
  });
  return items.map((item) => ({ designId: item.id, version: item.publishedVersion! }));
}

async function releases(tx: Tx, refs: Pointer[]): Promise<Released[]> {
  if (!refs.length) return [];
  const rows = await tx.workDesignRelease.findMany({
    where: { OR: refs },
    select: { designId: true, version: true, document: true, plan: true, checksum: true },
    orderBy: { designId: 'asc' },
  });
  if (rows.length !== refs.length)
    throw new HarnessError({
      code: 'INTEGRITY_FAILED',
      message: '部分发布记录缺失，请核对工作设计历史',
    });
  return rows.map((row) => {
    const document = workDesignSchema.parse(row.document);
    const plan = workPlanSchema.parse(row.plan);
    if (
      document.id !== row.designId ||
      plan.id !== row.designId ||
      plan.version !== row.version ||
      document.version !== row.version ||
      plan.checksum !== row.checksum
    ) {
      throw new HarnessError({
        code: 'INTEGRITY_FAILED',
        message: `设计 ${row.designId} 的发布记录与索引不一致`,
      });
    }
    return { document, plan };
  });
}

/** 能力版本以独立治理表为准，忽略已软删除版本及草稿角色。 */
export async function sourcesFor(tx: Tx, document?: WorkDesign): Promise<DesignSources> {
  const roles = new Map<string, RoleProfile>();
  const catalog = await governedCatalog(tx);
  const scenarios: DesignSources['scenarios'] = new Map();
  const roleRows = await tx.role.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      versions: {
        where: { published: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { document: true },
      },
    },
  });
  for (const row of roleRows) {
    const role = roleProfileSchema.safeParse(row.versions[0]?.document);
    if (role.success && role.data.metadata.id === row.id) roles.set(row.id, role.data);
  }
  if (document?.kind === 'team') {
    const ids = document.nodes.map((node) => node.scenarioId);
    for (const release of await releases(tx, await pointers(tx, ids))) {
      scenarios.set(release.document.id, release);
    }
  }
  return { roles, catalog, scenarios };
}

/** 保留团队原有的场景版本，重新解析权限或运行时发生变化的计划一律暂停下发。 */
export async function activePlans(tx: Tx, refs: Pointer[]) {
  const plans: WorkPlan[] = [];
  const blocked: Array<{ id: string; reason: string }> = [];
  if (!refs.length) return { plans, blocked };
  const current = await releases(tx, refs);
  const sources = await sourcesFor(tx);
  const pins = new Map<string, Pointer>();
  for (const { plan } of current) {
    if (plan.kind !== 'team') continue;
    for (const node of plan.nodes) {
      pins.set(node.scenarioId + '@' + node.scenarioVersion, {
        designId: node.scenarioId,
        version: node.scenarioVersion,
      });
    }
  }
  const historical = new Map(
    (await releases(tx, [...pins.values()])).map((item) => [
      item.plan.id + '@' + item.plan.version,
      item,
    ]),
  );
  for (const { document, plan } of current) {
    sources.scenarios.clear();
    if (plan.kind === 'team') {
      for (const node of plan.nodes) {
        const pinned = historical.get(node.scenarioId + '@' + node.scenarioVersion);
        if (pinned) sources.scenarios.set(node.scenarioId, pinned);
      }
    }
    const check = compileDesign(document, sources);
    if (!check.plan || checksumOf(check.plan) !== checksumOf(plan)) {
      blocked.push({
        id: document.id,
        reason: check.issues[0] ?? '角色、能力或依赖已变更，请复核后发布新版',
      });
    } else plans.push(plan);
  }
  return { plans, blocked };
}
