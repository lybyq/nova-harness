import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { capabilitySchema } from '@nova-cbb/harness-contracts';
import { AdminService } from './admin.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { DeploymentService } from '../configuration/deployment.service.js';
import type { EnvironmentSecretResolver } from '../configuration/environment-secret-resolver.js';

describe('能力编辑无审批字段', () => {
  it('旧客户端提交 status 不会恢复审批，也不会覆盖来源定位', async () => {
    const document = capabilitySchema.parse({
      id: 'jira',
      name: 'jira',
      displayName: 'Jira',
      type: 'mcp',
      source: { sourceId: 'npm', kind: 'npm', locator: '@nova/jira-mcp' },
      adminOverrides: { description: '已有说明' },
    });
    const update = vi.fn(async (query: unknown) => {
      expect(query).toBeDefined();
      return { status: 'DISABLED' };
    });
    const create = vi.fn(async () => ({}));
    const service = new AdminService(
      {
        capability: {
          findUnique: async () => ({
            effectiveData: document,
            adminOverrides: document.adminOverrides,
          }),
          update,
        },
        adminAuditLog: { create },
      } as unknown as PrismaService,
      {} as DeploymentService,
      {} as EnvironmentSecretResolver,
    );
    const result = await service.updateCapability('jira', {
      displayName: '新 Jira',
      status: 'needs-review',
      source: { locator: 'changed' },
    });
    expect(result).not.toHaveProperty('status');
    expect(result.adminOverrides).toEqual({ description: '已有说明', displayName: '新 Jira' });
    expect(result.source.locator).toBe('@nova/jira-mcp');
    expect(update.mock.calls[0]?.[0]).not.toHaveProperty('data.status');
  });
});
