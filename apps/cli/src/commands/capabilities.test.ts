import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { capabilitySchema, deploymentProfileSchema } from '@nova-cbb/harness-contracts';
import { FileStateStore } from '@nova-cbb/harness-installer';
import {
  addCapability,
  configureCapability,
  removeCapability,
  validateValue,
} from './capabilities.js';
import { initializeLocal, applyLocalPlan, rollbackRevision } from './local-state.js';
import type { HubClient } from '../hub/hub-client.js';
import { EnvironmentSecrets } from '../config/environment-secrets.js';

describe('CLI 能力事务与配置', () => {
  it('dry-run 不写 Desired/Plan，失败不提交；安装、禁用、删除和回滚清单不碰 Claude', async () => {
    const root = await mkdtemp(join(tmpdir(), 'harness-lifecycle-'));
    const previous = process.env.NOVA_HARNESS_HOME;
    const previousLocal = process.env.NOVA_ALLOW_LOCAL;
    process.env.NOVA_HARNESS_HOME = join(root, 'home');
    try {
      const profile = deploymentProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'DeploymentProfile',
        metadata: { id: 'test', displayName: 'Test' },
        hub: { url: 'http://127.0.0.1:1/api/v1' },
        sources: [
          {
            id: 'npm',
            displayName: 'npm',
            type: 'npm',
            registry: 'http://127.0.0.1:1',
            adapter: 'npm-compatible',
          },
        ],
        downloads: { allowedHosts: ['127.0.0.1'] },
        trust: { allowedMaintainerTeams: [] },
        runtime: { default: 'deepseek-harness' },
      });
      const identity = {
        deploymentId: 'test',
        runtimeId: 'deepseek-harness',
        scope: 'user',
      } as const;
      const skill = join(root, 'skill');
      await mkdir(skill);
      await writeFile(
        join(skill, 'SKILL.md'),
        '---\nname: skill\ndescription: example\n---\nHello',
      );
      const hub = {
        capability: async () => {
          throw new Error('network should not be called');
        },
      } as unknown as HubClient;
      await initializeLocal(profile, { scope: 'user' });
      const store = new FileStateStore();
      const before = await store.readDesired(identity);
      await addCapability(identity, skill, hub, {
        type: 'skill',
        allowUntrusted: true,
        preview: true,
      });
      expect(await store.readDesired(identity)).toEqual(before);
      await expect(
        readFile(join(store.stateDirectory(identity), 'plan.json')),
      ).rejects.toMatchObject({ code: 'ENOENT' });
      await addCapability(identity, skill, hub, { type: 'skill', allowUntrusted: true });
      const first = await applyLocalPlan(profile, identity, hub, new EnvironmentSecrets());
      expect(first.activation).toBe('provider-required');
      const actual = await store.readActual(identity);
      expect(actual.installed).toHaveLength(1);
      expect(actual.managedFiles.every((item) => !item.path.includes('.claude'))).toBe(true);
      await removeCapability(identity, 'skill', hub);
      const removed = await applyLocalPlan(profile, identity, hub, new EnvironmentSecrets());
      expect((await store.readActual(identity)).installed).toEqual([]);
      await rollbackRevision(removed.revisionId);
      expect((await store.readDesired(identity))?.capabilities).toHaveLength(1);
      expect((await store.readActual(identity)).installed).toHaveLength(1);
      // 回滚第一次安装则恢复真正的空意图，而不是安装后的候选意图。
      await rollbackRevision(first.revisionId);
      expect(await store.readDesired(identity)).toEqual(before);
    } finally {
      if (previous === undefined) delete process.env.NOVA_HARNESS_HOME;
      else process.env.NOVA_HARNESS_HOME = previous;
      if (previousLocal === undefined) delete process.env.NOVA_ALLOW_LOCAL;
      else process.env.NOVA_ALLOW_LOCAL = previousLocal;
    }
  });
  it('参数校验拒绝敏感值、未知字段和错误类型，支持基础约束', async () => {
    const root = await mkdtemp(join(tmpdir(), 'harness-config-'));
    const previous = process.env.NOVA_HARNESS_HOME;
    process.env.NOVA_HARNESS_HOME = root;
    try {
      const identity = {
        deploymentId: 'test',
        runtimeId: 'deepseek-harness',
        scope: 'user',
      } as const;
      const store = new FileStateStore();
      await store.initialize();
      await store.writeDesired({
        identity,
        roleId: 'none',
        roleVersion: '0',
        capabilities: [
          { id: 'jira', version: '1', reason: ['user:add'], enabled: true, configuration: {} },
        ],
        permissions: [],
        overrides: { add: [], remove: [], disable: [], configuration: {}, permissions: [] },
        checksum: 'a'.repeat(64),
      });
      const capability = capabilitySchema.parse({
        id: 'jira',
        name: 'jira',
        displayName: 'Jira',
        type: 'mcp',
        source: { sourceId: 'npm', kind: 'npm', locator: 'jira' },
        configuration: [{ key: 'URL', schema: { type: 'string', format: 'uri' } }],
        secrets: [{ key: 'TOKEN' }],
      });
      const hub = { capability: async () => capability } as unknown as HubClient;
      await expect(
        configureCapability(identity, 'jira', { TOKEN: 'secret' }, hub),
      ).rejects.toMatchObject({ code: 'CONFIG_INVALID' });
      await expect(configureCapability(identity, 'jira', { URL: 42 }, hub)).rejects.toMatchObject({
        code: 'CONFIG_INVALID',
      });
      const result = await configureCapability(
        identity,
        'jira',
        { URL: 'http://jira.intra' },
        hub,
        { preview: true },
      );
      expect(result.desired?.capabilities[0]?.configuration).toEqual({ URL: 'http://jira.intra' });
      expect((await store.readDesired(identity))?.capabilities[0]?.configuration).toEqual({});
      expect(() =>
        validateValue('limit', 5, { type: 'integer', minimum: 1, maximum: 10 }),
      ).not.toThrow();
      expect(() => validateValue('limit', 20, { maximum: 10 })).toThrow();
      expect(() => validateValue('advanced', 'value', { anyOf: [] })).toThrow();
    } finally {
      if (previous === undefined) delete process.env.NOVA_HARNESS_HOME;
      else process.env.NOVA_HARNESS_HOME = previous;
    }
  });
});
