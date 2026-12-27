import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { FileStateStore, identityKey } from '@nova-cbb/harness-installer';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';
import { ClaudeCodeRuntimeAdapter } from '@nova-cbb/runtime-claude-code';
import type {
  ActualRuntimeState,
  CompiledRuntimeArtifacts,
  RuntimeAdapter,
  RuntimeApplyResult,
  RuntimeCompileInput,
  RuntimeContext,
  RuntimePlan,
} from '@nova-cbb/harness-core';

/**
 * DeepSeek 资源清单适配器：只管理 Harness 自己的声明文件，不伪造官方配置或启动桌面端。
 * super-harness 后续通过 Capability Provider 消费此清单；安装就绪与实际加载明确区分。
 */
export class ResourceManifestAdapter implements RuntimeAdapter {
  readonly id = 'deepseek-harness';
  readonly displayName = 'DeepSeek Harness 资源清单';

  /** 这里只检测清单适配能力，不声称桌面端或 Agent Loop 已启动。 */
  async detect() {
    return { installed: true, capabilities: ['resource-manifest'], command: 'harness' };
  }

  /** 独立于用户原生配置，按部署/运行时/作用域分区定位声明文件。 */
  private path(context: RuntimeContext): string {
    return resolve(
      new FileStateStore().layout.runtime,
      this.id,
      identityKey(context.identity),
      'capabilities.json',
    );
  }

  /** 只读取受管清单；格式损坏显式失败，不将损坏当作文件不存在。 */
  async inspect(context: RuntimeContext): Promise<ActualRuntimeState> {
    const path = this.path(context);
    try {
      return {
        runtimeId: this.id,
        files: [
          { path, exists: true, content: JSON.parse(await readFile(path, 'utf8')) as unknown },
        ],
      };
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return { runtimeId: this.id, files: [{ path, exists: false }] };
      throw error;
    }
  }

  /** 保留所有配置类型、MCP 命令与凭据引用，禁用项不向 Provider 暴露为活动能力。 */
  async compile(
    input: RuntimeCompileInput,
    context: RuntimeContext,
  ): Promise<CompiledRuntimeArtifacts> {
    return {
      runtimeId: this.id,
      warnings: ['能力已准备；桌面端 Capability Provider 接入后才能实际加载。'],
      files: [
        {
          path: this.path(context),
          format: 'json',
          managedKeys: ['harness-resource-manifest'],
          content: {
            schemaVersion: 1,
            kind: 'HarnessResourceManifest',
            identity: context.identity,
            roleId: input.roleId,
            permissions: input.permissions,
            capabilities: input.capabilities.filter((item) => item.enabled),
            activation: 'provider-required',
          },
        },
      ],
    };
  }

  /** 仅写内容不同的清单，重复 apply 无副作用。 */
  async plan(desired: CompiledRuntimeArtifacts, actual: ActualRuntimeState): Promise<RuntimePlan> {
    return {
      runtimeId: this.id,
      warnings: desired.warnings,
      writes: desired.files.filter(
        (file) =>
          checksumOf(file.content) !==
          checksumOf(actual.files.find((item) => item.path === file.path)?.content ?? null),
      ),
    };
  }

  /** 原子替换自己拥有的清单，同时保留原文件供事务和手动 rollback 使用。 */
  async apply(plan: RuntimePlan): Promise<RuntimeApplyResult> {
    const result: RuntimeApplyResult = { changedFiles: [], backups: [] };
    for (const file of plan.writes) {
      await mkdir(dirname(file.path), { recursive: true });
      let backup = '';
      try {
        const content = await readFile(file.path);
        backup = `${file.path}.${process.pid}.${Date.now()}.backup`;
        await writeFile(backup, content, { mode: 0o600 });
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      }
      const temporary = `${file.path}.${process.pid}.tmp`;
      await writeFile(temporary, `${JSON.stringify(file.content, null, 2)}\n`, { mode: 0o600 });
      await rename(temporary, file.path);
      result.changedFiles.push(file.path);
      result.backups.push(backup);
    }
    return result;
  }

  /** 未接入桌面 Provider 时明确提示，不把“文件已下载”报告为“运行健康”。 */
  async doctor(context: RuntimeContext) {
    const found = await this.inspect(context);
    return {
      status: 'degraded' as const,
      checks: [
        {
          id: 'provider',
          status: 'degraded' as const,
          message: found.files[0]?.exists
            ? '资源清单就绪；等待 super-harness Provider 加载'
            : '尚未生成资源清单，请执行 harness add 或 harness apply',
        },
      ],
    };
  }

  /** Hub CLI 不代替桌面启动入口，避免偷偷启动旧 Claude Runtime。 */
  async launch(): Promise<number> {
    throw new HarnessError({
      code: 'COMPATIBILITY_ERROR',
      message: '请从 super-harness 桌面端启动任务；Hub CLI 只管理能力资源。',
    });
  }
}

/** 新部署默认使用资源清单；历史 Claude 配置仅在明确选择时进入旧适配器。 */
export function runtimeAdapter(id: string): RuntimeAdapter {
  if (id === 'deepseek-harness') return new ResourceManifestAdapter();
  if (id === 'claude-code') return new ClaudeCodeRuntimeAdapter();
  throw new HarnessError({ code: 'COMPATIBILITY_ERROR', message: `尚未实现 Runtime ${id}` });
}
