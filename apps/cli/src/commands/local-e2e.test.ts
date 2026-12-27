import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  capabilitySchema,
  deploymentProfileSchema,
  projectProfileSchema,
} from '@nova-cbb/harness-contracts';
import { FileStateStore } from '@nova-cbb/harness-installer';
import { describe, expect, it, vi } from 'vitest';
import { EnvironmentSecrets } from '../config/environment-secrets.js';
import { HubClient } from '../hub/hub-client.js';
import { addCapability } from './capabilities.js';
import {
  applyLocalPlan,
  createLocalPlan,
  initializeLocal,
  stateIdentity,
  setProjectDesired,
} from './local-state.js';

describe('CLI 本地能力 E2E', () => {
  it('passes every project role, pinned additions, configuration and disabled state to Hub', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nova-composed-project-'));
    const previous = process.env.NOVA_HARNESS_HOME;
    process.env.NOVA_HARNESS_HOME = resolve(root, 'home');
    try {
      const identity = {
        deploymentId: 'corp',
        runtimeId: 'claude-code',
        scope: 'project',
        projectId: root,
      } as const;
      await new FileStateStore().initialize();
      await mkdir(new FileStateStore().stateDirectory(identity), { recursive: true });
      const project = projectProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'ProjectProfile',
        metadata: { name: 'project' },
        extends: ['roles/frontend', 'roles/backend'],
        runtime: { default: 'claude-code', scope: 'project' },
        capabilities: {
          add: [{ id: 'jira', range: '1.2.0', configuration: { JIRA_URL: 'http://jira.intra' } }],
          disable: ['jira'],
          configuration: { jira: { JIRA_URL: 'http://jira.intra' } },
        },
      });
      const resolveHub = vi.fn(async (input: unknown) => {
        expect(input).toBeDefined();
        return {
          role: { metadata: { id: 'composed-test', version: '1' } },
          capabilities: [
            {
              id: 'jira',
              version: '1.2.0',
              reason: ['role:composed-test:recommended'],
              enabled: false,
              configuration: { JIRA_URL: 'http://jira.intra' },
            },
          ],
          permissions: [],
          requiredSecrets: [],
          warnings: [],
          checksum: 'a'.repeat(64),
        };
      });
      const plan = await setProjectDesired(identity, project, {
        resolve: resolveHub,
        capability: async () =>
          capabilitySchema.parse({
            id: 'jira',
            name: 'jira',
            displayName: 'Jira',
            type: 'mcp',
            source: { sourceId: 'npm', kind: 'npm', locator: 'jira' },
            versions: [{ version: '1.2.0', manifestChecksum: 'a'.repeat(64) }],
          }),
      } as unknown as HubClient);
      expect(resolveHub.mock.calls[0]?.[0]).toMatchObject({
        roles: ['frontend', 'backend'],
        add: [{ id: 'jira', range: '1.2.0' }],
        disable: ['jira'],
      });
      const desired = plan.desired;
      expect(await new FileStateStore().readDesired(identity)).toBeUndefined();
      expect(desired?.roleId).toBe('composed-test');
      expect(desired?.capabilities[0]?.configuration).toEqual({ JIRA_URL: 'http://jira.intra' });
      expect(desired?.overrides.add[0]?.range).toBe('1.2.0');
    } finally {
      restoreEnvironment('NOVA_HARNESS_HOME', previous);
    }
  });
  it('高风险能力无需发布审批，完成安装、Runtime 编译、Lock 和二次幂等 Plan', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nova-cli-e2e-'));
    const previousHome = process.env.NOVA_HARNESS_HOME;
    const previousApproval = process.env.NOVA_APPROVE_HIGH_RISK;
    const previousLocal = process.env.NOVA_ALLOW_LOCAL;
    process.env.NOVA_HARNESS_HOME = resolve(root, 'home');
    delete process.env.NOVA_APPROVE_HIGH_RISK;
    try {
      const skill = resolve(root, 'skill-e2e');
      await mkdir(skill, { recursive: true });
      await writeFile(
        resolve(skill, 'SKILL.md'),
        '---\nname: skill-e2e\ndescription: CLI local E2E\n---\n\n# Skill\n',
      );
      const profile = deploymentProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'DeploymentProfile',
        metadata: { id: 'local-e2e', displayName: 'Local E2E' },
        hub: { url: 'http://127.0.0.1:1/api/v1' },
        downloads: {
          allowedHosts: ['127.0.0.1'],
          allowedRedirectHosts: [],
          maxArchiveBytes: 1_000_000,
          maxExtractedBytes: 5_000_000,
          maxFiles: 100,
          allowLifecycleScripts: false,
        },
        sources: [
          {
            id: 'unused-npm',
            displayName: 'Unused',
            type: 'npm',
            registry: 'http://127.0.0.1:1',
            adapter: 'static-index',
            seedPackages: ['unused'],
          },
        ],
        runtime: { default: 'claude-code', mode: 'isolated' },
        trust: {
          allowedMaintainerTeams: [],
        },
      });
      const identity = stateIdentity(profile, 'user');
      const secrets = new EnvironmentSecrets();
      const hub = new HubClient(profile, secrets);
      await initializeLocal(profile, { scope: 'user', mode: 'isolated' });
      await addCapability(identity, skill, hub, { type: 'skill', allowUntrusted: true });
      const applied = await applyLocalPlan(profile, identity, hub, secrets);
      expect(applied.status).toBe('succeeded');
      const store = new FileStateStore();
      const actual = await store.readActual(identity);
      expect(actual.installed.map((item) => item.id)).toEqual(['skill-e2e']);
      const lock = JSON.parse(
        await readFile(resolve(store.stateDirectory(identity), 'harness.lock'), 'utf8'),
      ) as { kind: string; capabilities: unknown[] };
      expect(lock.kind).toBe('HarnessLock');
      expect(lock.capabilities).toHaveLength(1);
      expect((await createLocalPlan(identity)).operations).toEqual([]);
    } finally {
      restoreEnvironment('NOVA_HARNESS_HOME', previousHome);
      restoreEnvironment('NOVA_APPROVE_HIGH_RISK', previousApproval);
      restoreEnvironment('NOVA_ALLOW_LOCAL', previousLocal);
    }
  });
});

/** 精确恢复测试前环境变量，避免并行测试继承本地信任开关。 */
function restoreEnvironment(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}
