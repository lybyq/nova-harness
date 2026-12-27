import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionPlan, PlanOperation } from '@nova-cbb/harness-contracts';
import { checksumOf } from '@nova-cbb/harness-shared';
import { describe, expect, it } from 'vitest';
import { ApplyEngine, type OperationExecutor } from './apply-engine.js';
import { FileStateStore } from './state-store.js';

const identity = { deploymentId: 'test', runtimeId: 'claude-code', scope: 'user' } as const;
function plan(operations: PlanOperation[]): ExecutionPlan {
  return {
    id: 'plan-test',
    identity,
    createdAt: '2026-08-07T00:00:00.000Z',
    desiredChecksum: checksumOf('d'),
    actualChecksum: checksumOf('a'),
    catalogChecksum: checksumOf('c'),
    operations,
    warnings: [],
    requiredSecrets: [],
    breakingChanges: [],
  };
}

describe('ApplyEngine', () => {
  it('prepare 后提交失败会恢复旧 Desired；验证失败释放进程锁', async () => {
    const root = await mkdtemp(join(tmpdir(), 'harness-transaction-'));
    const store = new FileStateStore(root);
    await store.initialize();
    const before = {
      identity,
      roleId: 'old',
      roleVersion: '1',
      capabilities: [],
      permissions: [],
      overrides: { add: [], remove: [], disable: [], configuration: {}, permissions: [] },
      checksum: checksumOf('old'),
    };
    await store.writeDesired(before);
    const executor: OperationExecutor = {
      execute: async (operation) => ({ operationId: operation.id }),
      rollback: async () => {},
    };
    const engine = new ApplyEngine(store, executor);
    await expect(
      engine.apply(plan([]), {
        prepare: async () => {
          await store.writeDesired({ ...before, roleId: 'new', checksum: checksumOf('new') });
        },
        commit: async () => {
          throw new Error('commit failed');
        },
      }),
    ).rejects.toMatchObject({ code: 'APPLY_FAILED' });
    expect(await store.readDesired(identity)).toEqual(before);
    await expect(
      engine.apply(plan([]), {
        validate: async () => {
          throw new Error('stale');
        },
      }),
    ).rejects.toThrow('stale');
    await expect(readFile(store.layout.lock)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('rolls back completed operations in reverse order', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nova-installer-'));
    const events: string[] = [];
    const executor: OperationExecutor = {
      async execute(operation) {
        events.push(`do:${operation.id}`);
        if (operation.id === 'op-0002') throw new Error('boom');
        return { operationId: operation.id };
      },
      async rollback(operation) {
        events.push(`undo:${operation.id}`);
      },
    };
    const operations: PlanOperation[] = [1, 2].map((index) => ({
      id: `op-000${index}`,
      type: 'write-runtime-config',
      target: 'claude-code',
      destructive: false,
      details: {},
    }));
    await expect(
      new ApplyEngine(new FileStateStore(root), executor).apply(plan(operations)),
    ).rejects.toMatchObject({ code: 'APPLY_FAILED' });
    expect(events).toEqual(['do:op-0001', 'do:op-0002', 'undo:op-0001']);
    const revisions = join(root, 'state', 'revisions');
    const [revision] = await readdir(revisions);
    expect(revision).toBeDefined();
    const result = JSON.parse(
      await readFile(join(revisions, revision!, 'result.json'), 'utf8'),
    ) as { status: string };
    expect(result.status).toBe('rolled-back');
  });
});
