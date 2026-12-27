import type { NpmSourceConfig } from '@nova-cbb/harness-contracts';
import { describe, expect, it } from 'vitest';
import { NpmSource } from './npm-source.js';

const config: NpmSourceConfig = {
  id: 'npm-test',
  displayName: 'npm Test',
  enabled: true,
  type: 'npm',
  registry: 'https://registry.example.test',
  adapter: 'static-index',
  scopes: ['@nova'],
  packagePatterns: ['@nova/*-mcp'],
  seedPackages: ['@nova/jira-mcp', '@other/ignored'],
  manifestField: 'novaHarness',
  http: { timeoutMs: 2_000, retries: 1, retryBaseDelayMs: 1, concurrency: 2 },
};

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('NpmSource', () => {
  it('精准读取私有 Scope 的版本 README，未提供版本文档时回退包级 README', async () => {
    const source = new NpmSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        expect(decodeURIComponent(url.pathname)).toBe('/@nova/jira-mcp');
        expect(new Headers(init?.headers).get('accept')).toBe('application/json');
        return json({
          readme: '# 包级文档',
          readmeFilename: 'README.md',
          versions: { '1.0.0': { readme: '# 版本文档' } },
        });
      },
    });
    expect(await source.readReadme('@nova/jira-mcp', '1.0.0')).toEqual({
      content: '# 版本文档',
      path: 'README.md',
      version: '1.0.0',
    });
    expect(await source.readReadme('@nova/jira-mcp', '2.0.0')).toEqual({
      content: '# 包级文档',
      path: 'README.md',
    });
  });

  it('Registry 未提供文档时返回缺失，而不把 npm 哨兵文本当成 README', async () => {
    const source = new NpmSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async () => json({ versions: {}, readme: 'ERROR: No README data found!' }),
    });
    expect(await source.readReadme('@nova/jira-mcp')).toBeUndefined();
  });
  it('requests full metadata and preserves declarations for each package version', async () => {
    const source = new NpmSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async (_input, init) => {
        expect(new Headers(init?.headers).get('accept')).toBe('application/json');
        return json({
          name: '@nova/jira-mcp',
          'dist-tags': { latest: '2.0.0' },
          versions: {
            '1.0.0': {
              version: '1.0.0',
              dist: { tarball: 'https://registry.example.test/v1.tgz' },
              novaHarness: { dependencies: [{ id: 'helper', range: '^1' }] },
            },
            '2.0.0': {
              version: '2.0.0',
              dist: { tarball: 'https://registry.example.test/v2.tgz' },
              novaHarness: {
                id: 'jira',
                riskLevel: 'high',
                dependencies: [{ id: 'helper', range: '^2' }],
                conflicts: [{ id: 'legacy', reason: 'exclusive' }],
                secrets: [{ key: 'JIRA_TOKEN' }],
                configuration: [{ key: 'JIRA_URL' }],
                runtimeBindings: { 'claude-code': { type: 'mcp' } },
              },
            },
          },
        });
      },
    });
    const capability = (await source.discover())[0]!.capability;
    expect(capability.riskLevel).toBe('high');
    expect(capability.secrets[0]?.key).toBe('JIRA_TOKEN');
    expect(capability.configuration[0]?.key).toBe('JIRA_URL');
    expect(capability.versions[0]?.dependencies[0]?.range).toBe('^1');
    expect(capability.versions[1]?.dependencies[0]?.range).toBe('^2');
    expect(capability.versions[1]?.runtimeBindings['claude-code']?.type).toBe('mcp');
  });
  it.each(['static-index', 'cnpm', 'nexus'] as const)(
    'uses deterministic seeds with %s without catalog review status',
    async (adapter) => {
      const source = new NpmSource({
        config: { ...config, adapter },
        secrets: { get: async () => undefined },
        fetch: async (input) => {
          const url = new URL(input instanceof Request ? input.url : input.toString());
          expect(decodeURIComponent(url.pathname)).toBe('/@nova/jira-mcp');
          return json({
            name: '@nova/jira-mcp',
            description: 'Jira integration',
            maintainers: [{ name: 'platform' }],
            'dist-tags': { latest: '1.2.0' },
            versions: {
              '1.2.0': {
                name: '@nova/jira-mcp',
                version: '1.2.0',
                dist: {
                  tarball: 'https://registry.example.test/@nova/jira-mcp/-/jira-mcp-1.2.0.tgz',
                  integrity: 'sha512-test',
                },
              },
            },
          });
        },
      });
      const result = await source.discover();
      expect(result).toHaveLength(1);
      expect(result[0]?.capability).toMatchObject({
        id: 'jira',
        type: 'mcp',
      });
      expect(result[0]?.capability).not.toHaveProperty('status');
      expect(result[0]?.capability.versions[0]?.integrity).toBe('sha512-test');
    },
  );

  it('sends bearer authentication only to the configured registry host', async () => {
    let authorization: string | null = null;
    const source = new NpmSource({
      config: { ...config, authRef: 'TEST/NPM_TOKEN' },
      secrets: { get: async () => 'secret-token' },
      fetch: async (_input, init) => {
        authorization = new Headers(init?.headers).get('authorization');
        return json({
          name: '@nova/jira-mcp',
          'dist-tags': { latest: '1.0.0' },
          versions: {
            '1.0.0': {
              name: '@nova/jira-mcp',
              version: '1.0.0',
              dist: { tarball: 'https://registry.example.test/jira.tgz' },
            },
          },
        });
      },
    });
    await source.discover();
    expect(authorization).toBe('Bearer secret-token');
  });

  it('rejects a static index hosted outside the registry trust boundary', async () => {
    const source = new NpmSource({
      config: { ...config, staticIndexUrl: 'https://evil.example.test/index.json' },
      secrets: { get: async () => undefined },
      fetch: async () => json({ packages: [] }),
    });
    await expect(source.discover()).rejects.toMatchObject({
      code: 'UNTRUSTED_SOURCE',
    });
  });
});

describe('Nexus npm directory', () => {
  const registry = 'https://repo.example.test/nexus/repository/nova-hosted/';
  const deployment = { ...config, registry, adapter: 'nexus' as const, seedPackages: [] };
  const row = { name: 'jira-mcp', group: '@nova', format: 'npm', repository: 'nova-hosted' };
  const secrets = { get: async () => undefined };
  it('keeps the reverse proxy prefix and deduplicates versions across scoped pages', async () => {
    const urls: string[] = [];
    const source = new NpmSource({
      config: deployment,
      secrets,
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        urls.push(url.pathname);
        if (url.pathname === '/nexus/service/rest/v1/components') {
          expect(url.searchParams.get('repository')).toBe('nova-hosted');
          if (url.searchParams.has('continuationToken')) {
            expect(url.searchParams.get('continuationToken')).toBe('page&2');
            return json({ items: [row, { ...row, group: 'other' }], continuationToken: null });
          }
          return json({ items: [row, { ...row, name: 'ui' }], continuationToken: 'page&2' });
        }
        expect(decodeURIComponent(url.pathname)).toBe(
          '/nexus/repository/nova-hosted/@nova/jira-mcp',
        );
        return json({
          name: '@nova/jira-mcp',
          'dist-tags': { latest: '1.0.0' },
          versions: {
            '1.0.0': {
              name: '@nova/jira-mcp',
              version: '1.0.0',
              dist: { tarball: registry + 'jira.tgz' },
            },
          },
        });
      },
    });
    await source.ping();
    expect(urls).toHaveLength(1);
    expect((await source.discover()).map((p) => p.name)).toEqual(['@nova/jira-mcp']);
    expect(urls).toHaveLength(4);
  });
  it.each([
    { items: [row], continuationToken: 'repeat' },
    { items: [{ ...row, repository: 'other' }], continuationToken: null },
    { items: [{ ...row, name: '../escape' }], continuationToken: null },
    { items: [], continuationToken: 5 },
  ])('stops malformed pages without syncing a partial list', async (page) => {
    const source = new NpmSource({ config: deployment, secrets, fetch: async () => json(page) });
    await expect(source.discover()).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  });
  it('never downgrades the registry protocol to load an index', async () => {
    const source = new NpmSource({
      config: { ...deployment, staticIndexUrl: registry.replace('https:', 'http:') + 'index' },
      secrets,
      fetch: async () => json({}),
    });
    await expect(source.discover()).rejects.toMatchObject({ code: 'UNTRUSTED_SOURCE' });
  });
  it('does not enumerate the entire server when no namespace is set', async () => {
    const source = new NpmSource({
      config: { ...deployment, scopes: [], packagePatterns: [] },
      secrets,
      fetch: async () => json({}),
    });
    await expect(source.discover()).rejects.toMatchObject({ code: 'CONFIG_INVALID' });
  });
});
