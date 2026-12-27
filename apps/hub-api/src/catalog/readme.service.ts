import { Injectable } from '@nestjs/common';
import { capabilitySchema } from '@nova-cbb/harness-contracts';
import { HarnessError } from '@nova-cbb/harness-shared';
import { GitLabSource } from '@nova-cbb/source-gitlab';
import { NpmSource } from '@nova-cbb/source-npm';
import { DeploymentService } from '../configuration/deployment.service.js';
import { EnvironmentSecretResolver } from '../configuration/environment-secret-resolver.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** 能力详情的只读文档响应；凭据、来源请求头和原始异常不进入文档。 */
export interface CapabilityReadme {
  capabilityId: string;
  found: boolean;
  content: string;
  path: string;
  source: 'gitlab' | 'npm' | 'local';
  ref?: string;
  truncated: boolean;
}

/** 按已配置的企业来源读取 README，不接受浏览器指定的 URL 或访问令牌。 */
@Injectable()
export class ReadmeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deployment: DeploymentService,
    private readonly secrets: EnvironmentSecretResolver,
  ) {}

  /**
   * 获取默认展示版本文档；GitLab 标签无文档时尝试仓库 HEAD，并明确返回实际引用。
   * @param id Hub 中已存在且未移除的能力 ID。
   * @returns README 或明确的缺失结果；来源不可达及权限错误不伪装成文档缺失。
   */
  async get(id: string): Promise<CapabilityReadme> {
    const row = await this.prisma.capability.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: {
          where: { deletedAt: null },
          orderBy: [{ recommended: 'desc' }, { createdAt: 'desc' }],
          take: 1,
        },
      },
    });
    if (!row)
      throw new HarnessError({ code: 'NOT_FOUND', message: `Capability ${id} was not found` });
    const capability = capabilitySchema.parse(row.effectiveData);
    const result: CapabilityReadme = {
      capabilityId: id,
      found: false,
      content: '',
      path: '',
      source: capability.source.kind,
      truncated: false,
    };
    if (capability.source.kind === 'local') return result;
    const source = (await this.deployment.get()).sources.find(
      (item) => item.id === capability.source.sourceId && item.enabled,
    );
    if (!source || source.type !== capability.source.kind)
      throw new HarnessError({
        code: 'CONFIG_INVALID',
        message: '该能力的 README 来源未配置或已停用',
      });
    let document: { content: string; path: string } | undefined;
    if (source.type === 'gitlab') {
      const projectId = capability.source.projectId;
      if (!projectId)
        throw new HarnessError({
          code: 'CONFIG_INVALID',
          message: '该能力缺少 GitLab 项目编号，请重新同步来源',
        });
      const reader = new GitLabSource({ config: source, secrets: this.secrets });
      const ref = row.versions[0]?.commitSha ?? 'HEAD';
      document = await reader.readReadme(projectId, ref);
      result.ref = ref;
      if (!document && ref !== 'HEAD') {
        document = await reader.readReadme(projectId, 'HEAD');
        result.ref = 'HEAD';
      }
    } else {
      const packageName = capability.source.packageName ?? capability.source.locator;
      const readme = await new NpmSource({ config: source, secrets: this.secrets }).readReadme(
        packageName,
        row.versions[0]?.version,
      );
      document = readme;
      if (readme?.version) result.ref = readme.version;
    }
    if (!document) return result;
    // 文档独立于目录分页返回；限制展示长度，避免超大 README 阻塞界面。
    const limit = 256_000;
    return {
      ...result,
      found: true,
      path: document.path,
      content: document.content.slice(0, limit),
      truncated: document.content.length > limit,
    };
  }
}
