import { describe, expect, it, vi } from 'vitest';

const registerPractices = vi.hoisted(() => vi.fn(async () => ({ total: 11, added: 0 })));
vi.mock('../../prisma/practices.js', () => ({ registerPractices }));
const database = vi.hoisted(() => ({
  role: {
    findUnique: vi.fn(async (): Promise<{ id: string } | null> => ({ id: 'existing-role' })),
    upsert: vi.fn(),
  },
  roleVersion: { upsert: vi.fn() },
  $disconnect: vi.fn(),
}));
vi.mock('@prisma/client', () => ({
  PrismaClient: class {
    role = database.role;
    roleVersion = database.roleVersion;
    $disconnect = database.$disconnect;
  },
}));

describe('role seed on service restart', () => {
  it('leaves existing role mappings and versions untouched', async () => {
    await import('../../prisma/seed.js');
    expect(registerPractices).toHaveBeenCalledOnce();
    expect(database.role.findUnique).toHaveBeenCalled();
    expect(database.role.upsert).not.toHaveBeenCalled();
    expect(database.roleVersion.upsert).not.toHaveBeenCalled();
    expect(database.$disconnect).toHaveBeenCalled();
  });
  it('does not publish missing default roles before their resources have been qualified', async () => {
    vi.clearAllMocks();
    vi.resetModules();
    database.role.findUnique.mockResolvedValue(null);
    await import('../../prisma/seed.js');
    expect(database.role.upsert).toHaveBeenCalled();
    for (const [query] of database.role.upsert.mock.calls)
      expect(query).toMatchObject({ create: { published: false }, update: {} });
    for (const [query] of database.roleVersion.upsert.mock.calls)
      expect(query).toMatchObject({ create: { published: false }, update: {} });
  });
});
