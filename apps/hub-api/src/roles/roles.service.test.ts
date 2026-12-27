import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { roleProfileSchema } from '@nova-cbb/harness-contracts';
import { RolesService } from './roles.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const role = roleProfileSchema.parse({
  apiVersion: 'harness.nova/v1',
  kind: 'RoleProfile',
  metadata: { id: 'custom', displayName: 'Custom', version: '1.0.0' },
  runtime: { default: 'claude-code' },
  capabilities: {},
});

describe('role drafts and publishing', () => {
  it('keeps the latest published role visible when a newer draft exists', async () => {
    const findMany = vi.fn(async (query: unknown) => {
      expect(query).toBeDefined();
      return [];
    });
    const service = new RolesService({ role: { findMany } } as unknown as PrismaService);
    await service.list(true);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      include: { versions: { where: { published: true }, take: 1 } },
    });
    await service.list();
    expect(findMany.mock.calls[1]?.[0]).toMatchObject({ include: { versions: { take: 1 } } });
    expect(findMany.mock.calls[1]?.[0]).not.toHaveProperty('include.versions.where');
  });
  it('refuses to overwrite a published version', async () => {
    const upsert = vi.fn();
    const transaction = {
      roleVersion: { findUnique: async () => ({ published: true, checksum: 'old' }) },
      role: { upsert },
    };
    const service = new RolesService({
      $transaction: async (callback: (value: unknown) => unknown) => callback(transaction),
    } as unknown as PrismaService);
    await expect(service.save(role)).rejects.toMatchObject({ code: 'PLAN_CONFLICT' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('loads the latest draft for editing and filters published versions for installation', async () => {
    const findFirst = vi.fn(async (query: unknown) => {
      expect(query).toBeDefined();
      return { versions: [{ document: role }] };
    });
    const service = new RolesService({ role: { findFirst } } as unknown as PrismaService);
    await service.get('custom');
    expect(findFirst.mock.calls[0]?.[0]).toMatchObject({
      include: { versions: { orderBy: { createdAt: 'desc' } } },
    });
    await service.get('custom', true);
    expect(findFirst.mock.calls[1]?.[0]).toMatchObject({
      include: { versions: { where: { published: true } } },
    });
  });

  it('does not publish a role whose composition fails validation', async () => {
    const transaction = vi.fn();
    const service = new RolesService({
      role: { findFirst: async () => ({ versions: [{ document: role }] }) },
      $transaction: transaction,
    } as unknown as PrismaService);
    vi.spyOn(service, 'validate').mockResolvedValue({
      valid: false,
      missingCapabilities: ['missing'],
      conflicts: [],
      installationOrder: [],
      warnings: [],
    });
    await expect(service.publish('custom')).rejects.toMatchObject({ code: 'CONFIG_INVALID' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses stale publication expectations before starting a transaction', async () => {
    const transaction = vi.fn();
    const service = new RolesService({
      role: {
        findFirst: async () => ({
          versions: [
            { id: 'version-id', version: '1.0.0', checksum: 'a'.repeat(64), document: role },
          ],
        }),
      },
      $transaction: transaction,
    } as unknown as PrismaService);
    vi.spyOn(service, 'validate').mockResolvedValue({
      valid: true,
      missingCapabilities: [],
      conflicts: [],
      installationOrder: [],
      warnings: [],
    });
    await expect(
      service.publish('custom', { expectedVersion: '1.0.0', expectedChecksum: 'b'.repeat(64) }),
    ).rejects.toMatchObject({ code: 'PLAN_STALE' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('binds the final update to the validated checksum', async () => {
    const update = vi.fn(async () => ({}));
    const checksum = 'a'.repeat(64);
    const service = new RolesService({
      role: {
        findFirst: async () => ({
          versions: [{ id: 'version-id', version: '1.0.0', checksum, document: role }],
        }),
        update,
      },
      roleVersion: { update },
      $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
    } as unknown as PrismaService);
    vi.spyOn(service, 'validate').mockResolvedValue({
      valid: true,
      missingCapabilities: [],
      conflicts: [],
      installationOrder: [],
      warnings: [],
    });
    await service.publish('custom', { expectedVersion: '1.0.0', expectedChecksum: checksum });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'version-id', checksum },
      data: { published: true },
    });
  });
});
