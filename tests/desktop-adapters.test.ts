/** 离线声明回归：六个已知 npm MCP、准确 bin 和角色迁移继承图，不依赖内网账号。 */
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { capabilitySchema, sourceManifestSchema } from '@nova-cbb/harness-contracts';
import { assertRoleUpgrade, prepareDesktopRoles } from '../scripts/import-desktop-roles.js';

describe('desktop adapter declarations', () => {
  it('rejects downgrade and accepts immutable same-version or newer migrations', () => {
    expect(() => assertRoleUpgrade('1.2.0', '1.1.0')).toThrow('ROLE_VERSION_NOT_NEWER');
    expect(() => assertRoleUpgrade('1.1.0', '1.1.0')).not.toThrow();
    expect(() => assertRoleUpgrade('1.1.0', '1.2.0')).not.toThrow();
  });
  it('all six npm adapter declarations use exact bins and official runtime bindings', async () => {
    const presets = JSON.parse(
      await readFile(new URL('../manifests/mcp-adapters/desktop.json', import.meta.url), 'utf8'),
    );
    expect(Object.keys(presets)).toHaveLength(6);
    for (const preset of Object.values(presets))
      expect(sourceManifestSchema.safeParse(preset).success).toBe(true);
    expect(
      presets['@nova-cbb/jira-mcp'].runtimeBindings['deepseek-harness'].configuration.env
        .JIRA_CONFIG_MODE,
    ).toBe('env-only');
    expect(presets.dbhub.runtimeBindings['deepseek-harness'].configuration.args).toContain('stdio');
  });
  it('migration remaps explicit IDs and validates all capabilities before returning parents first', () => {
    const role = {
      apiVersion: 'harness.nova/v1',
      kind: 'RoleProfile',
      metadata: { id: 'base', displayName: 'Base', version: '1.1.0' },
      runtime: { default: 'deepseek-harness' },
      capabilities: { required: [{ id: 'memory' }] },
    };
    const capability = capabilitySchema.parse({
      id: 'memory-private',
      name: 'Memory',
      displayName: 'Memory',
      type: 'mcp',
      source: { sourceId: 'npm', kind: 'npm', locator: '@nova-cbb/memory-mcp' },
      versions: [
        {
          version: '1.0.0',
          manifestChecksum: 'a'.repeat(64),
          runtimeBindings: {
            'deepseek-harness': { type: 'mcp', compatibility: '*', configuration: {} },
          },
        },
      ],
    });
    expect(() => prepareDesktopRoles([role], [])).toThrow(/MISSING/);
    const child = {
      ...role,
      metadata: { ...role.metadata, id: 'frontend' },
      extends: ['base'],
      capabilities: {},
    };
    const result = prepareDesktopRoles([child, role], [capability], { memory: 'memory-private' });
    expect(result.map((item) => item.metadata.id)).toEqual(['base', 'frontend']);
    expect(result[0].capabilities.required[0].id).toBe('memory-private');
    expect(() =>
      prepareDesktopRoles(
        [role],
        [{ ...capability, versions: [{ ...capability.versions[0], runtimeBindings: {} }] }],
        { memory: 'memory-private' },
      ),
    ).toThrow(/BINDING_MISSING/);
  });
});
