import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { capabilitySchema } from '@nova-cbb/harness-contracts';
import { CatalogService, toApiCapability } from './catalog.service.js';
import { CatalogQueryDto } from './catalog-query.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** 构造内网旧数据库行，验证历史状态不再改变公开目录。 */
function historicalRow(status: string) {
  const capability = capabilitySchema.parse({
    id: 'jira',
    type: 'mcp',
    name: 'jira',
    displayName: 'Jira',
    source: { sourceId: 'npm', kind: 'npm', locator: '@nova/jira-mcp' },
  });
  return {
    ...capability,
    type: 'MCP',
    status,
    riskLevel: 'CRITICAL',
    sourceId: 'npm',
    sourceLocator: '@nova/jira-mcp',
    updatedAt: '2026-10-11T00:00:00Z',
    effectiveData: {
      ...capability,
      status: 'needs-review',
      adminOverrides: { status: 'disabled' },
    },
  };
}

describe('发布即进入 Hub 目录', () => {
  it('版本投影保留管理员治理后的运行时和依赖', async () => {
    const service = new CatalogService(new PrismaService());
    const bindings = { 'deepseek-harness': { type: 'skill' } };
    const dependencies = [{ id: 'nova-verify', range: '*' }];
    const metadata = {
      version: '1.0.0',
      recommended: true,
      manifestChecksum: 'a'.repeat(64),
      runtimeBindings: bindings,
      dependencies,
    };
    const row = toApiCapability({
      ...historicalRow('ACTIVE'),
      versions: [{ ...metadata, metadata }],
    });
    vi.spyOn(service, 'get').mockResolvedValue(row);
    expect(await service.compatibility('jira')).toEqual([
      { version: '1.0.0', runtimeBindings: bindings },
    ]);
    expect(await service.dependencies('jira')).toMatchObject([{ version: '1.0.0', dependencies }]);
  });

  it('精确来源匹配不会受分页影响，重复坐标要求来源选择', async () => {
    const row = historicalRow('DISABLED');
    const findMany = vi.fn(async () => [row]);
    const service = new CatalogService({ capability: { findMany } } as unknown as PrismaService);
    expect((await service.lookup({ kind: 'npm', locator: '@nova/jira-mcp' })).id).toBe('jira');
    await expect(service.lookup({ kind: 'npm', locator: 'jira' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    findMany.mockResolvedValue([row, row]);
    await expect(service.lookup({ kind: 'npm', locator: '@nova/jira-mcp' })).rejects.toMatchObject({
      code: 'PLAN_CONFLICT',
    });
  });
  it.each(['NEEDS_REVIEW', 'DISABLED', 'EXPERIMENTAL'])(
    '旧数据库状态 %s 不参与筛选或返回值',
    async (status) => {
      const findMany = vi.fn(async () => [historicalRow(status)]);
      const service = new CatalogService({
        capability: { count: async () => 1, findMany },
        $transaction: async (queries: Promise<unknown>[]) => Promise.all(queries),
      } as unknown as PrismaService);
      const result = await service.list(new CatalogQueryDto());
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null },
          orderBy: [{ displayName: 'asc' }],
        }),
      );
      expect(result.total).toBe(1);
      expect(result.data[0]).not.toHaveProperty('status');
      expect(result.data[0]?.adminOverrides).not.toHaveProperty('status');
      expect(result.data[0]?.riskLevel).toBe('critical');
    },
  );
});
