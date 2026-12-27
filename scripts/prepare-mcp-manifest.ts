/** 按准确 npm 包名把已验证的适配声明写入包元数据；默认只检查，不发布、不改版本。 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { sourceManifestSchema } from '@nova-cbb/harness-contracts';

/**
 * @param packageFile 用户明确指定的 package.json。
 * @param apply 是否执行本地修改；默认只检查。
 * @param adapterFile 自定义 JSON 适配文件，必须声明准确 packageName；省略则读取内置六包声明。
 * @returns 包坐标与声明摘要；不执行 MCP、下载依赖或发布，已存在的不同声明不会被覆盖。
 */
export async function prepareMcpManifest(packageFile: string, apply = false, adapterFile?: string) {
  const path = resolve(packageFile),
    rawPackage: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (!rawPackage || typeof rawPackage !== 'object' || Array.isArray(rawPackage))
    throw new Error('MCP_PACKAGE_NOT_SUPPORTED');
  const pkg = rawPackage as Record<string, unknown>;
  if (typeof pkg.name !== 'string') throw new Error('MCP_PACKAGE_NOT_SUPPORTED');
  let rawPreset: unknown;
  if (adapterFile) {
    const adapter: unknown = JSON.parse(await readFile(resolve(adapterFile), 'utf8'));
    if (!adapter || typeof adapter !== 'object' || Array.isArray(adapter))
      throw new Error('MCP_ADAPTER_INVALID');
    if (!('packageName' in adapter) || adapter.packageName !== pkg.name)
      throw new Error('MCP_PACKAGE_NAME_MISMATCH');
    if ('packageVersion' in adapter && adapter.packageVersion !== pkg.version)
      throw new Error('MCP_PACKAGE_VERSION_MISMATCH');
    if (!('manifest' in adapter)) throw new Error('MCP_ADAPTER_INVALID');
    rawPreset = adapter.manifest;
  } else {
    const rawPresets: unknown = JSON.parse(
      await readFile(new URL('../manifests/mcp-adapters/desktop.json', import.meta.url), 'utf8'),
    );
    if (!rawPresets || typeof rawPresets !== 'object' || Array.isArray(rawPresets))
      throw new Error('MCP_PACKAGE_NOT_SUPPORTED');
    rawPreset = (rawPresets as Record<string, unknown>)[pkg.name];
  }
  if (
    !rawPreset ||
    typeof rawPreset !== 'object' ||
    !('id' in rawPreset) ||
    typeof rawPreset.id !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(rawPreset.id)
  )
    throw new Error('MCP_PACKAGE_NOT_SUPPORTED');
  // 声明 Schema 不包含索引 ID／展示名称；保留已准入的元数据，避免发布后 ID 被推导成另一个包名。
  const preset = rawPreset;
  const declarations = sourceManifestSchema.parse(rawPreset);
  if (!preset || !pkg.bin || typeof pkg.version !== 'string')
    throw new Error('MCP_PACKAGE_NOT_SUPPORTED');
  const binding = declarations.runtimeBindings['deepseek-harness'];
  if (
    binding?.type !== 'mcp' ||
    (binding.configuration.transport !== undefined && binding.configuration.transport !== 'stdio')
  )
    throw new Error('MCP_STDIO_BINDING_REQUIRED');
  const bin = binding.configuration.bin;
  const bins =
    pkg.bin && typeof pkg.bin === 'object' && !Array.isArray(pkg.bin)
      ? (pkg.bin as Record<string, unknown>)
      : undefined;
  const entry =
    typeof pkg.bin === 'string' && bin === undefined
      ? pkg.bin
      : typeof bin === 'string'
        ? bins?.[bin]
        : undefined;
  if (
    typeof entry !== 'string' ||
    !/^(?:\.\/)?[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(entry) ||
    entry.split('/').some((part) => part === '..')
  )
    throw new Error('MCP_BIN_MISMATCH');
  if (pkg.novaHarness !== undefined && !isDeepStrictEqual(pkg.novaHarness, preset))
    throw new Error('MCP_MANIFEST_ALREADY_CUSTOMIZED');
  if (apply)
    await writeFile(path, `${JSON.stringify({ ...pkg, novaHarness: preset }, null, 2)}\n`, 'utf8');
  return {
    package: pkg.name,
    version: pkg.version,
    id: preset.id,
    applied: apply,
    needsNewPublishedVersion: true,
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[process.argv.indexOf('--package') + 1];
  const adapterIndex = process.argv.indexOf('--manifest');
  const adapterFile = adapterIndex < 0 ? undefined : process.argv[adapterIndex + 1];
  if (!process.argv.includes('--package') || !file) {
    console.error('MCP_PACKAGE_PATH_REQUIRED');
    process.exitCode = 1;
  } else if (adapterIndex >= 0 && (!adapterFile || adapterFile.startsWith('--'))) {
    console.error('MCP_ADAPTER_PATH_REQUIRED');
    process.exitCode = 1;
  } else
    prepareMcpManifest(file, process.argv.includes('--apply'), adapterFile)
      .then((value) => console.log(JSON.stringify(value)))
      .catch(() => {
        console.error('MCP_MANIFEST_PREPARATION_FAILED');
        process.exitCode = 1;
      });
}
