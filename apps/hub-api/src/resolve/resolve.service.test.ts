import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { capabilitySchema, roleProfileSchema } from '@nova-cbb/harness-contracts';
import { ResolveService } from './resolve.service.js';
import type { RolesService } from '../roles/roles.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('Hub role composition', () => {
  it('resolves all roles, inherited capabilities, exact additions and configuration', async () => {
    const roles = new Map(
      ['frontend', 'backend'].map((id) => [
        id,
        roleProfileSchema.parse({
          apiVersion: 'harness.nova/v1',
          kind: 'RoleProfile',
          metadata: { id, displayName: id, version: '1.0.0' },
          runtime: { default: 'claude-code' },
          capabilities: { required: [{ id: `${id}-skill` }] },
        }),
      ]),
    );
    const capabilities = ['frontend-skill', 'backend-skill', 'jira'].map((id) => ({
      effectiveData: capabilitySchema.parse({
        id,
        type: 'skill',
        name: id,
        displayName: id,
        status: 'active',
        source: { kind: 'gitlab', sourceId: 'corp', locator: id },
        versions: [
          {
            version: '1.0.0',
            manifestChecksum: 'a'.repeat(64),
            runtimeBindings: { 'claude-code': { type: 'skill' } },
          },
          { version: '2.0.0', recommended: true, manifestChecksum: 'b'.repeat(64) },
        ],
      }),
    }));
    const rows = capabilities.map(({ effectiveData }) => ({
      id: effectiveData.id,
      type: 'SKILL',
      riskLevel: 'LOW',
      effectiveData,
      versions: effectiveData.versions.map((version) => ({ ...version, metadata: version })),
    }));
    const service = new ResolveService(
      { capability: { findMany: async () => rows } } as unknown as PrismaService,
      {
        get: async (id: string, published: boolean) => {
          expect(published).toBe(true);
          return roles.get(id);
        },
      } as unknown as RolesService,
    );
    const result = await service.resolve({
      role: 'frontend',
      roles: ['frontend', 'backend'],
      add: [{ id: 'jira', range: '1.0.0' }],
      configuration: { jira: { URL: 'http://jira.intra' } },
    });
    expect(result.capabilities.map((item) => item.id)).toEqual([
      'frontend-skill',
      'backend-skill',
      'jira',
    ]);
    expect(result.capabilities.find((item) => item.id === 'jira')).toMatchObject({
      version: '1.0.0',
      configuration: { URL: 'http://jira.intra' },
    });
    expect(result.role.extends).toEqual(['frontend', 'backend']);
    // 已禁用的版本仍在同步缓存中，不能重新被编译或安装。
    rows[0]!.versions = [];
    await expect(service.resolve({ role: 'frontend' })).rejects.toMatchObject({
      code: 'COMPATIBILITY_ERROR',
    });
  });
});
