import { describe, expect, it } from 'vitest';
import { capabilitySchema, desiredStateSchema } from '@nova-cbb/harness-contracts';
import { CapabilityManager } from './capability-manager.js';

/** 纯服务测试固定目录版本，不执行网络或安装脚本。 */
function fixture() {
  const capability = capabilitySchema.parse({
    id: 'jira',
    type: 'mcp',
    name: 'jira',
    displayName: 'Jira',
    source: { sourceId: 'npm', kind: 'npm', locator: '@corp/jira' },
    versions: [
      { version: '1.0.0', manifestChecksum: 'a'.repeat(64) },
      {
        version: '2.0.0',
        recommended: true,
        manifestChecksum: 'b'.repeat(64),
        dependencies: [{ id: 'helper', range: '^1' }],
      },
    ],
  });
  const helper = capabilitySchema.parse({
    ...capability,
    id: 'helper',
    versions: [{ version: '1.0.0', recommended: true, manifestChecksum: 'a'.repeat(64) }],
  });
  const current = desiredStateSchema.parse({
    identity: { deploymentId: 'corp', runtimeId: 'deepseek-harness', scope: 'user' },
    roleId: 'unassigned',
    roleVersion: '0',
    permissions: [],
    checksum: 'a'.repeat(64),
    overrides: { add: [{ id: 'jira', range: '1.0.0' }], disable: ['jira'] },
    capabilities: [
      {
        id: 'jira',
        version: '1.0.0',
        reason: ['user:add'],
        enabled: false,
        configuration: { URL: 'http://jira.intra' },
      },
    ],
  });
  const manager = new CapabilityManager({
    get: async (id) => {
      if (id === 'jira') return capability;
      if (id === 'helper') return helper;
      throw new Error(`unknown ${id}`);
    },
  });
  return { manager, current, capability, helper };
}

describe('共享 CapabilityManager', () => {
  it('add/update 保留参数和禁用状态，更新固定版本并补齐依赖，输入不变', async () => {
    const { manager, current } = fixture();
    const before = structuredClone(current);
    const next = await manager.add(current, 'jira');
    expect(next.capabilities.map((item) => item.id)).toEqual(['helper', 'jira']);
    expect(next.capabilities[1]).toMatchObject({
      version: '2.0.0',
      enabled: false,
      configuration: { URL: 'http://jira.intra' },
    });
    expect(next.overrides.add[0]?.range).toBe('2.0.0');
    expect(current).toEqual(before);
    expect((await manager.update(current, 'jira')).overrides.add[0]?.range).toBe('2.0.0');
  });
  it('删除保留参数，重装恢复参数；不存在的 ID 明确失败', async () => {
    const { manager, current } = fixture();
    const removed = await manager.remove(current, 'jira');
    expect(removed.capabilities).toEqual([]);
    expect((await manager.add(removed, 'jira', '1.0.0')).capabilities[0]?.configuration).toEqual(
      current.capabilities[0]?.configuration,
    );
    await expect(manager.update(current, 'typo')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(manager.remove(current, 'typo')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('拒绝删除/禁用被活动能力依赖的资源，禁用依赖方后可以禁用依赖', async () => {
    const { manager, current } = fixture();
    const updated = await manager.update(current, 'jira');
    const enabled = await manager.setEnabled(updated, 'jira', true);
    await expect(manager.remove(enabled, 'helper')).rejects.toMatchObject({
      code: 'PLAN_CONFLICT',
    });
    await expect(manager.setEnabled(enabled, 'helper', false)).rejects.toMatchObject({
      code: 'PLAN_CONFLICT',
    });
    expect((await manager.setEnabled(updated, 'helper', false)).capabilities[0]?.enabled).toBe(
      false,
    );
  });
  it('保留角色 required，禁止删除；冲突版本不产生候选状态', async () => {
    const { manager, current, capability } = fixture();
    current.capabilities[0]!.reason = ['role:engineer:required'];
    await expect(manager.remove(current, 'jira')).rejects.toMatchObject({ code: 'PLAN_CONFLICT' });
    capability.versions[1]!.conflicts = [{ id: 'helper', range: '*', reason: 'test' }];
    await expect(manager.update(current, 'jira')).rejects.toMatchObject({ code: 'PLAN_CONFLICT' });
    expect(current.capabilities[0]?.version).toBe('1.0.0');
  });
});
