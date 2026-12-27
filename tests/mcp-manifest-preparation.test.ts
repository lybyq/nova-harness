/** 新 MCP 通过自定义声明接入，不修改内置名单；校验不启动代码或执行发布。 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { prepareMcpManifest } from '../scripts/prepare-mcp-manifest.js';

const temporary: string[] = [];
afterEach(async () => {
  for (const directory of temporary.splice(0))
    await rm(directory, { recursive: true, force: true });
});

async function fixture(
  options: {
    name?: string;
    version?: string;
    bin?: string;
    manifest?: object;
    existing?: object;
  } = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'harness-mcp-manifest-'));
  temporary.push(directory);
  const packageFile = join(directory, 'package.json');
  const adapterFile = join(directory, 'adapter.json');
  const manifest = options.manifest ?? {
    id: 'future-mcp',
    displayName: 'Future MCP',
    configuration: [
      { key: 'BASE_URL', required: true, description: '服务地址', schema: { type: 'string' } },
    ],
    secrets: [{ key: 'API_TOKEN', required: true, scope: 'user', description: '用户令牌' }],
    runtimeBindings: {
      'deepseek-harness': {
        type: 'mcp',
        configuration: { bin: 'future-mcp', args: [], env: { SERVICE_URL: '${BASE_URL}' } },
      },
    },
  };
  const pkg = {
    name: options.name ?? '@internal/future-mcp',
    version: options.version ?? '1.0.0',
    bin: { 'future-mcp': options.bin ?? './lib/server.js' },
    ...(options.existing ? { novaHarness: options.existing } : {}),
  };
  await writeFile(packageFile, JSON.stringify(pkg));
  await writeFile(
    adapterFile,
    JSON.stringify({ packageName: '@internal/future-mcp', packageVersion: '1.0.0', manifest }),
  );
  return { packageFile, adapterFile, manifest, before: await readFile(packageFile, 'utf8') };
}

describe('自定义 npm MCP 适配', () => {
  it('未知的未来包默认只检查；显式应用保持包名、版本和秘密引用', async () => {
    const f = await fixture();
    expect(await prepareMcpManifest(f.packageFile, false, f.adapterFile)).toMatchObject({
      package: '@internal/future-mcp',
      applied: false,
      needsNewPublishedVersion: true,
    });
    expect(await readFile(f.packageFile, 'utf8')).toBe(f.before);
    await prepareMcpManifest(f.packageFile, true, f.adapterFile);
    expect(JSON.parse(await readFile(f.packageFile, 'utf8'))).toMatchObject({
      name: '@internal/future-mcp',
      version: '1.0.0',
      novaHarness: f.manifest,
    });
    // 等价对象不依赖键顺序，不会将幂等检查误判为覆盖用户自定义声明。
    expect(await prepareMcpManifest(f.packageFile, false, f.adapterFile)).toMatchObject({
      applied: false,
    });
  });
  it.each([
    [{ name: '@wrong/future-mcp' }, 'MCP_PACKAGE_NAME_MISMATCH'],
    [{ version: '2.0.0' }, 'MCP_PACKAGE_VERSION_MISMATCH'],
    [{ bin: '../other/server.js' }, 'MCP_BIN_MISMATCH'],
    [{ bin: 'E:/other/server.js' }, 'MCP_BIN_MISMATCH'],
    [{ existing: { id: 'user-customized' } }, 'MCP_MANIFEST_ALREADY_CUSTOMIZED'],
  ])('拒绝错误坐标或入口，且不修改源文件：%s', async (options, code) => {
    const f = await fixture(options);
    await expect(prepareMcpManifest(f.packageFile, true, f.adapterFile)).rejects.toThrow(code);
    expect(await readFile(f.packageFile, 'utf8')).toBe(f.before);
  });
  it('拒绝没有官方 stdio MCP 绑定的声明', async () => {
    const f = await fixture({
      manifest: {
        id: 'future-mcp',
        runtimeBindings: {
          'deepseek-harness': { type: 'plugin', configuration: { bin: 'future-mcp' } },
        },
      },
    });
    await expect(prepareMcpManifest(f.packageFile, false, f.adapterFile)).rejects.toThrow(
      'MCP_STDIO_BINDING_REQUIRED',
    );
  });
  it('未提供自定义声明时仍拒绝未知包，不猜测账号配置', async () => {
    const f = await fixture();
    await expect(prepareMcpManifest(f.packageFile)).rejects.toThrow('MCP_PACKAGE_NOT_SUPPORTED');
  });
  it('单入口字符串 bin 必须省略绑定 bin，与桌面下载器一致', async () => {
    const f = await fixture({
      manifest: {
        id: 'future-mcp',
        runtimeBindings: { 'deepseek-harness': { type: 'mcp', configuration: { args: [] } } },
      },
    });
    await writeFile(
      f.packageFile,
      JSON.stringify({ name: '@internal/future-mcp', version: '1.0.0', bin: './lib/server.js' }),
    );
    expect(await prepareMcpManifest(f.packageFile, false, f.adapterFile)).toMatchObject({
      applied: false,
    });
  });
  it('Playwright 声明保留精确版本和浏览器隔离参数', async () => {
    const adapter = JSON.parse(
      await readFile(new URL('../manifests/mcp-adapters/playwright.json', import.meta.url), 'utf8'),
    );
    expect(adapter.packageVersion).toBe('0.0.80');
    expect(adapter.manifest.runtimeBindings['deepseek-harness'].configuration.bin).toBe(
      'playwright-mcp',
    );
    expect(adapter.manifest.runtimeBindings['deepseek-harness'].configuration.args).toContain(
      '--isolated',
    );
    expect(adapter.manifest.secrets).toEqual([]);
  });
});
