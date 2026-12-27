import type { GitLabSourceConfig } from '@nova-cbb/harness-contracts';
import { describe, expect, it } from 'vitest';
import { GitLabSource } from './gitlab-source.js';

const config: GitLabSourceConfig = {
  id: 'gitlab-test',
  displayName: 'GitLab Test',
  enabled: true,
  type: 'gitlab',
  baseUrl: 'https://gitlab.example.test',
  apiPath: '/api/v4',
  rootGroup: 'nova',
  skillGroupPath: 'skills',
  pluginGroupPath: 'plugins',
  recursive: true,
  includeSharedProjects: false,
  manifestPath: 'nova.manifest.yaml',
  http: { timeoutMs: 2_000, retries: 1, retryBaseDelayMs: 1, concurrency: 2 },
};

function json(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('GitLabSource', () => {
  it('在同一固定提交中发现多个 Skill，并分别保留入口和 manifest 路径', async () => {
    const source = new GitLabSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        const path = decodeURIComponent(url.pathname);
        if (path.endsWith('/groups/nova/skills')) return json({ id: 10 });
        if (path.endsWith('/groups/nova/plugins')) return json({ id: 20 });
        if (path.endsWith('/groups/10/projects')) return json([project(101, 'bundle')]);
        if (path.endsWith('/groups/20/projects')) return json([]);
        if (path.endsWith('/repository/commits')) return json([{ id: 'a'.repeat(40) }]);
        if (path.endsWith('/repository/tags') || path.endsWith('/members/all')) return json([]);
        if (path.endsWith('/repository/tree')) {
          expect(url.searchParams.get('ref')).toBe('a'.repeat(40));
          return json([
            { type: 'blob', path: 'skills/frontend/SKILL.md' },
            { type: 'blob', path: 'skills/backend/SKILL.md' },
          ]);
        }
        if (path.includes('/repository/files/')) return json({}, 404);
        throw new Error(`Unexpected ${path}`);
      },
    });
    const items = await source.discover();
    expect(items.map((item) => item.entryPath)).toEqual([
      'skills/frontend/SKILL.md',
      'skills/backend/SKILL.md',
    ]);
    expect(
      items.every((item) => item.defaultBranchCommitSha === 'a'.repeat(40) && item.entryExists),
    ).toBe(true);
  });
  it('读取固定提交的 README，回退大小写文件名并复用私有来源凭据', async () => {
    const source = new GitLabSource({
      config: { ...config, authRef: 'GITLAB/TOKEN' },
      secrets: { get: async () => 'fixture-token' },
      fetch: async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        expect(url.searchParams.get('ref')).toBe('a'.repeat(40));
        expect(new Headers(init?.headers).get('PRIVATE-TOKEN')).toBe('fixture-token');
        expect(init?.redirect).toBe('error');
        if (url.pathname.endsWith('README.md')) return json({}, 404);
        return json({
          encoding: 'base64',
          content: Buffer.from('# 企业 Skill\n\n完整文档').toString('base64'),
        });
      },
    });
    expect(await source.readReadme(101, 'a'.repeat(40))).toEqual({
      content: '# 企业 Skill\n\n完整文档',
      path: 'README.MD',
    });
  });

  it('README 缺失与认证错误分别处理，401 不继续遍历文件名', async () => {
    const missing = new GitLabSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async () => json({}, 404),
    });
    expect(await missing.readReadme(101, 'HEAD')).toBeUndefined();
    let calls = 0;
    const denied = new GitLabSource({
      config,
      secrets: { get: async () => undefined },
      fetch: async () => {
        calls += 1;
        return json({}, 401);
      },
    });
    await expect(denied.readReadme(101, 'HEAD')).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(calls).toBe(1);
  });
  it('discovers paginated skill and plugin projects and treats missing manifests as absence', async () => {
    const requests: URL[] = [];
    const fetch = async (input: string | URL | Request): Promise<Response> => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      requests.push(url);
      const path = decodeURIComponent(url.pathname);
      if (path.endsWith('/groups/nova/skills')) return json({ id: 10, full_path: 'nova/skills' });
      if (path.endsWith('/groups/nova/plugins')) return json({ id: 20, full_path: 'nova/plugins' });
      if (path.endsWith('/groups/10/projects') && url.searchParams.get('page') === '1') {
        return json([project(101, 'skill-a')], 200, { 'x-next-page': '2' });
      }
      if (path.endsWith('/groups/10/projects')) return json([]);
      if (path.endsWith('/groups/20/projects')) return json([project(202, 'plugin-a')]);
      if (path.includes('/repository/files/nova.manifest.yaml')) return json({}, 404);
      if (path.includes('/repository/files/README.md')) return json({}, 404);
      if (path.includes('/repository/files/package.json')) return json({}, 404);
      if (path.endsWith('/members/all')) return json([]);
      if (path.includes('/repository/files/SKILL.md')) {
        return json({ encoding: 'base64', content: Buffer.from('# Skill').toString('base64') });
      }
      if (path.includes('/repository/files/.claude-plugin/plugin.json')) {
        return json({ encoding: 'base64', content: Buffer.from('{}').toString('base64') });
      }
      if (path.endsWith('/repository/commits')) return json([{ id: 'a'.repeat(40) }]);
      if (path.endsWith('/repository/tags')) return json([]);
      throw new Error(`Unexpected request: ${url.toString()}`);
    };

    const source = new GitLabSource({ config, secrets: { get: async () => undefined }, fetch });
    const result = await source.discover();
    expect(result.map((item) => [item.capabilityType, item.project.path])).toEqual([
      ['skill', 'skill-a'],
      ['plugin', 'plugin-a'],
    ]);
    expect(result.every((item) => item.entryExists && item.manifestContent === undefined)).toBe(
      true,
    );
    expect(requests.some((url) => url.searchParams.get('page') === '2')).toBe(true);
    expect(
      requests
        .filter((url) => url.pathname.includes('/repository/files/'))
        .every((url) => url.searchParams.get('ref') === 'a'.repeat(40)),
    ).toBe(true);
  });

  it('uses a secret reference without exposing it in the URL', async () => {
    let privateToken: string | null = null;
    const source = new GitLabSource({
      config: { ...config, authRef: 'TEST/GITLAB_TOKEN' },
      secrets: { get: async () => 'very-secret' },
      fetch: async (input, init) => {
        privateToken = new Headers(init?.headers).get('private-token');
        const url = new URL(input instanceof Request ? input.url : input.toString());
        expect(url.toString()).not.toContain('very-secret');
        return json({ id: 1, full_path: 'nova' });
      },
    });
    await source.ping();
    expect(privateToken).toBe('very-secret');
  });
});

function project(id: number, path: string) {
  return {
    id,
    name: path,
    path,
    path_with_namespace: `nova/${path}`,
    description: null,
    default_branch: 'main',
    archived: false,
    visibility: 'private',
    topics: [],
    last_activity_at: new Date(0).toISOString(),
    web_url: `https://gitlab.example.test/nova/${path}`,
  };
}
