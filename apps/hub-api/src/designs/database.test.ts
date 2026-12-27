import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { workDesignSchema, roleProfileSchema, type WorkDesign } from '@nova-cbb/harness-contracts';
import { PrismaService } from '../prisma/prisma.service.js';
import { RolesService } from '../roles/roles.service.js';
import { DesignsService } from './designs.service.js';

const database = process.env.NOVA_DESIGN_TEST_DATABASE_URL;
const suffix = randomUUID().slice(0, 8);
const capId = 'entry-' + suffix;
const roleId = 'role-' + suffix;
const sceneId = 'scene-' + suffix;
const teamId = 'team-' + suffix;
const sourceId = 'source-' + suffix;
const scene = workDesignSchema.parse({
  id: sceneId,
  name: '接口开发',
  description: '创建服务',
  kind: 'scenario',
  version: '1.0.0',
  triggers: ['开发'],
  exclusions: [],
  roleId,
  entrySkill: capId,
  practices: ['sdd', 'tdd', 'aidd'],
  inputs: [],
  rules: [],
  reviewer: '项目负责人',
  deliverable: '接口测试',
  maxTurns: 8,
  timeoutMinutes: 10,
  maxRetries: 1,
  steps: [
    {
      id: 'read',
      name: '分析',
      kind: 'reason',
      instructions: '核对业务范围',
      capabilityIds: [capId],
      output: '规格',
    },
  ],
});
const team = workDesignSchema.parse({
  id: teamId,
  name: '协同开发',
  version: '1.0.0',
  description: '',
  kind: 'team',
  triggers: [],
  exclusions: [],
  nodes: [{ id: 'project', scenarioId: sceneId, dependsOn: [], reviewer: '用户代表' }],
});

async function setup(prisma: PrismaService) {
  const capability = {
    id: capId,
    type: 'skill',
    name: 'entry',
    displayName: '启动技能',
    source: { kind: 'npm', sourceId, locator: capId },
    versions: [
      {
        version: '1.0.0',
        manifestChecksum: 'a'.repeat(64),
        runtimeBindings: { nova: { type: 'skill' } },
      },
    ],
  };
  const version = capability.versions[0]!;
  await prisma.catalogSource.create({
    data: { id: sourceId, displayName: sourceId, type: 'NPM', config: {} },
  });
  await prisma.capability.create({
    data: {
      id: capId,
      type: 'SKILL',
      name: 'entry',
      displayName: '启动技能',
      sourceId,
      sourceLocator: capId,
      effectiveData: capability,
      versions: {
        create: {
          version: version.version,
          manifestChecksum: version.manifestChecksum,
          metadata: version,
        },
      },
    },
  });
  const role = roleProfileSchema.parse({
    apiVersion: 'harness.nova/v1',
    kind: 'RoleProfile',
    metadata: { id: roleId, displayName: '研发', version: '1.0.0' },
    runtime: { default: 'nova' },
    capabilities: { required: [{ id: capId }] },
  });
  const roles = new RolesService(prisma);
  await roles.save({ ...role, expectedRowVersion: 0 });
  await expect(roles.save({ ...role, expectedRowVersion: 0 })).rejects.toMatchObject({
    code: 'PLAN_STALE',
  });
  await expect(roles.save({ ...role, expectedRowVersion: 9 })).rejects.toMatchObject({
    code: 'PLAN_STALE',
  });
  await roles.publish(roleId);
  await roles.save({
    ...role,
    metadata: { ...role.metadata, displayName: '私有草稿', version: '2.0.0' },
    expectedRowVersion: 2,
  });
  const visible = await roles.list(true);
  expect(visible.find((row) => row.id === roleId)?.displayName).toBe('研发');
}

async function clean(prisma: PrismaService) {
  const ids = [sceneId, teamId];
  await prisma.$transaction([
    prisma.adminAuditLog.deleteMany({
      where: { resourceType: 'work-design', resourceId: { in: ids } },
    }),
    prisma.workDesignRelease.deleteMany({ where: { designId: { in: ids } } }),
    prisma.workDesign.deleteMany({ where: { id: { in: ids } } }),
    prisma.role.deleteMany({ where: { id: roleId } }),
    prisma.capability.deleteMany({ where: { id: capId } }),
    prisma.catalogSource.deleteMany({ where: { id: sourceId } }),
  ]);
}

async function publish(service: DesignsService, document: WorkDesign, expectedRevision: number) {
  const check = await service.preview({ document });
  expect(check.issues).toEqual([]);
  return service.publish(document.id, { expectedRevision, expectedChecksum: check.plan!.checksum });
}

describe.skipIf(!database)('PostgreSQL 工作设计事务', () => {
  it('草稿隔离，只有一次并发保存成功，发布时重新编译，保留历史，禁用后阻断目录', async () => {
    const prisma = new PrismaService({ datasourceUrl: database! });
    const service = new DesignsService(prisma);
    try {
      await setup(prisma);
      const read = await service.catalog();
      await service.save(sceneId, { document: scene, expectedRevision: 0 });
      expect(await service.catalog(read.revision)).toMatchObject({ unchanged: true });
      const edits = await Promise.allSettled(
        [1, 2].map(() => service.save(sceneId, { document: scene, expectedRevision: 1 })),
      );
      expect(edits.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
      expect(edits.find((row) => row.status === 'rejected')).toMatchObject({
        reason: { status: 409 },
      });
      await expect(
        service.publish(sceneId, { expectedRevision: 2, expectedChecksum: 'e'.repeat(64) }),
      ).rejects.toMatchObject({ status: 409 });
      expect(await service.history(sceneId)).toEqual([]);
      await publish(service, scene, 2);
      await service.save(teamId, { document: team, expectedRevision: 0 });
      await publish(service, team, 1);
      const first = await service.catalog(read.revision);
      expect(first.plans.map((row) => row.id)).toEqual(expect.arrayContaining([sceneId, teamId]));
      await expect(
        service.save(sceneId, { document: { ...scene, name: '无法覆盖' }, expectedRevision: 3 }),
      ).rejects.toMatchObject({ status: 409 });
      await service.save(sceneId, { document: scene, expectedRevision: 3 });
      await expect(publish(service, scene, 4)).rejects.toMatchObject({ status: 409 });
      expect(await service.history(sceneId)).toHaveLength(1);
      const changed = { ...scene, version: '2.0.0', description: '升级后的服务' };
      await service.save(sceneId, { document: changed, expectedRevision: 4 });
      await publish(service, changed, 5);
      const second = await service.catalog(first.revision);
      expect(second.plans.find((item) => item.id === sceneId)?.version).toBe('2.0.0');
      expect(second.plans.find((item) => item.id === teamId)?.nodes[0]?.scenarioVersion).toBe(
        '1.0.0',
      );
      const history = await service.history(sceneId);
      expect(history.map((entry) => entry.version)).toEqual(['2.0.0', '1.0.0']);
      const restored = { ...history[1]!.document, version: '3.0.0' };
      await service.save(sceneId, { document: restored, expectedRevision: 6 });
      await publish(service, restored, 7);
      const restoredCatalog = await service.catalog(second.revision);
      expect(restoredCatalog.plans.find((item) => item.id === sceneId)).toMatchObject({
        version: '3.0.0',
        description: scene.description,
      });
      await prisma.capabilityVersion.updateMany({
        where: { capabilityId: capId },
        data: { deletedAt: new Date() },
      });
      const after = await service.catalog(restoredCatalog.revision);
      expect(after.blocked.map((item) => item.id)).toEqual(
        expect.arrayContaining([sceneId, teamId]),
      );
      expect(after.plans.some((item) => item.id === sceneId || item.id === teamId)).toBe(false);
      expect(
        await prisma.adminAuditLog.count({
          where: { resourceId: sceneId, action: 'design.publish' },
        }),
      ).toBe(3);
    } finally {
      try {
        await clean(prisma);
      } finally {
        await prisma.$disconnect();
      }
    }
  }, 30000);
});
