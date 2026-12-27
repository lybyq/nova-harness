import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { capabilitySchema, gitLabSourceSchema, npmSourceSchema } from '@nova-cbb/harness-contracts';
import { HarnessError } from '@nova-cbb/harness-shared';
import { GitLabSource } from '@nova-cbb/source-gitlab';
import { NpmSource } from '@nova-cbb/source-npm';
import { ReadmeService } from './readme.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { DeploymentService } from '../configuration/deployment.service.js';
import type { EnvironmentSecretResolver } from '../configuration/environment-secret-resolver.js';

afterEach(() => vi.restoreAllMocks());

/** 为来源文档测试构造已同步能力和隔离的配置，不访问企业网络。 */
function service(kind: 'gitlab' | 'npm') {
  const source =
    kind === 'gitlab'
      ? gitLabSourceSchema.parse({
          id: 'corp',
          displayName: 'Corp',
          type: kind,
          baseUrl: 'https://gitlab.intra',
          rootGroup: 'ai',
        })
      : npmSourceSchema.parse({
          id: 'corp',
          displayName: 'Corp',
          type: kind,
          registry: 'https://npm.intra',
          adapter: 'static-index',
          seedPackages: ['@corp/jira-mcp'],
        });
  const capability = capabilitySchema.parse({
    id: 'jira',
    name: 'jira',
    displayName: 'Jira',
    type: kind === 'gitlab' ? 'skill' : 'mcp',
    source: {
      sourceId: 'corp',
      kind,
      locator: '@corp/jira-mcp',
      projectId: 101,
      packageName: '@corp/jira-mcp',
    },
  });
  const findFirst = vi.fn(async () => ({
    effectiveData: capability,
    versions: [{ version: '1.0.0', commitSha: 'a'.repeat(40) }],
  }));
  const get = vi.fn(async () => ({ sources: [source] }));
  return {
    instance: new ReadmeService(
      { capability: { findFirst } } as unknown as PrismaService,
      { get } as unknown as DeploymentService,
      {} as EnvironmentSecretResolver,
    ),
    findFirst,
    get,
  };
}

describe('详情页默认 README 来源读取', () => {
  it('GitLab 优先读取展示版本固定提交，返回真实文件名和引用', async () => {
    const reader = vi
      .spyOn(GitLabSource.prototype, 'readReadme')
      .mockResolvedValue({ content: '# 企业 Skill', path: 'README.md' });
    const result = await service('gitlab').instance.get('jira');
    expect(reader).toHaveBeenCalledWith(101, 'a'.repeat(40));
    expect(result).toMatchObject({
      found: true,
      content: '# 企业 Skill',
      path: 'README.md',
      ref: 'a'.repeat(40),
    });
  });

  it('Tag 没有 README 时读取 HEAD，明确标注不是固定版本文档', async () => {
    const reader = vi
      .spyOn(GitLabSource.prototype, 'readReadme')
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ content: '# 当前仓库说明', path: 'README.md' });
    const result = await service('gitlab').instance.get('jira');
    expect(reader).toHaveBeenLastCalledWith(101, 'HEAD');
    expect(result.ref).toBe('HEAD');
  });

  it('npm 按私有 Scope 包名读取，包级 README 不冒充固定版本文档', async () => {
    const reader = vi
      .spyOn(NpmSource.prototype, 'readReadme')
      .mockResolvedValue({ content: '# Jira MCP', path: 'README.md' });
    const result = await service('npm').instance.get('jira');
    expect(reader).toHaveBeenCalledWith('@corp/jira-mcp', '1.0.0');
    expect(result).toMatchObject({ found: true, source: 'npm', content: '# Jira MCP' });
    expect(result).not.toHaveProperty('ref');
  });

  it('没有文档时返回明确缺失信息，保留有效能力详情', async () => {
    vi.spyOn(GitLabSource.prototype, 'readReadme').mockResolvedValue(undefined);
    expect(await service('gitlab').instance.get('jira')).toMatchObject({
      found: false,
      content: '',
      capabilityId: 'jira',
    });
  });

  it('认证错误不会伪装成 README 缺失，也不会切换到无凭据读取', async () => {
    const reader = vi
      .spyOn(GitLabSource.prototype, 'readReadme')
      .mockRejectedValue(
        new HarnessError({ code: 'AUTH_INVALID', message: 'GitLab authentication failed' }),
      );
    await expect(service('gitlab').instance.get('jira')).rejects.toMatchObject({
      code: 'AUTH_INVALID',
    });
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it('限制大文档的展示长度并明确报告截断', async () => {
    vi.spyOn(NpmSource.prototype, 'readReadme').mockResolvedValue({
      content: 'a'.repeat(300_000),
      path: 'README.md',
    });
    const result = await service('npm').instance.get('jira');
    expect(result.content).toHaveLength(256_000);
    expect(result.truncated).toBe(true);
  });
});
