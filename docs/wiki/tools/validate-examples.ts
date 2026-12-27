/** 使用当前共享契约及可用的桌面校验器检查文档样例，不安装、运行 MCP 或发布任何资源。 */
import { readFile, writeFile, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { roleProfileSchema, sourceManifestSchema } from '@nova-cbb/harness-contracts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** @param file Wiki 内的相对文件。 @returns 已解析但尚需校验的 JSON。 */
async function json(file: string): Promise<unknown> {
  return JSON.parse(await readFile(resolve(root, file), 'utf8'));
}
/** @param value 已解析输入。 @returns 对象；拒绝数组与空值。 */
function object(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}
const checks: string[] = [];
const pkg = object(await json('examples/wiki-mcp-package.json'));
const adapter = object(await json('examples/wiki-mcp-adapter.json'));
const declaration = sourceManifestSchema.parse(pkg.novaHarness);
assert.equal(adapter.packageName, pkg.name);
assert.equal(adapter.packageVersion, pkg.version);
assert.deepEqual(adapter.manifest, pkg.novaHarness);
assert.ok(object(pkg.bin)[String(declaration.runtimeBindings['deepseek-harness']?.configuration.bin)]);
checks.push('npm 声明契约、适配文件一致性与 bin 对应');
roleProfileSchema.parse(await json('examples/frontend-role.json'));
checks.push('RoleProfile 契约');
for (const file of ['examples/company-review/nova.manifest.yaml', 'examples/native-plugin/nova.manifest.yaml', 'examples/engineering-bundle/nova.manifest.yaml']) {
  sourceManifestSchema.parse(parse(await readFile(resolve(root, file), 'utf8')));
}
checks.push('Skill、Plugin、Bundle 来源清单契约');
const skill = await readFile(resolve(root, 'examples/company-review/SKILL.md'), 'utf8');
assert.match(skill, /^---\r?\nname:/);
assert.match(skill, /\ndescription:/);
const bundle = object(await json('examples/engineering-bundle/package.json'));
const patchFile = String(object(object(bundle.dsh).bundle).patch);
const patch = parse(await readFile(resolve(root, 'examples/engineering-bundle', patchFile), 'utf8'));
assert.ok(Array.isArray(patch) && patch.length > 0);
assert.equal(patch[0].insert[0].name, `${bundle.name}/session-note`);
await access(resolve(root, 'examples/engineering-bundle', String(object(bundle.exports)['./session-note'])));
checks.push('Skill 前言与 Bundle patch/入口引用');
const desktopPath = resolve(root, '../../../super-harness/apps/nova-enterprise/src');
let desktopChecks = 'not-run: adjacent Nova Agent repository unavailable';
try { await access(resolve(desktopPath, 'team-settings.ts')); } catch (_error) { /* 搬入内网仅携带文档时可只校验 Hub 契约。 */ }
try {
  await access(resolve(desktopPath, 'team-settings.ts'));
  const teamSettings = await import(pathToFileURL(resolve(desktopPath, 'team-settings.ts')).href);
  const catalog = await import(pathToFileURL(resolve(desktopPath, 'catalog.ts')).href);
  const team = object(await json('examples/frontend-qa-team.json'));
  const roles = team.roles as string[];
  teamSettings.teamMembers(team.members, roles);
  const tasks = teamSettings.teamTasks(team.tasks, roles);
  assert.equal(tasks[1].dependsOn[0], tasks[0].id);
  const fields = catalog.fields({ configuration: declaration.configuration, secrets: declaration.secrets });
  assert.throws(() => catalog.configuration(fields, {}, {}, {}));
  const values = catalog.configuration(fields, { WIKI_URL: 'https://wiki.internal' }, { WIKI_TOKEN: 'example-not-a-real-token' }, {});
  assert.equal(values.secrets.WIKI_TOKEN, 'example-not-a-real-token');
  desktopChecks = 'pass';
  checks.push('当前桌面动态字段、缺参拒绝和团队成员/DAG 校验');
} catch (error) {
  if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
}
const receipt = { date: '2026-10-18', status: 'pass', checks, desktopChecks, limitations: ['未执行真实 MCP/Plugin/Bundle 安装与激活', '未访问内网', '兼容范围仍需实际运行矩阵验证'] };
await writeFile(resolve(root, 'site/example-check.json'), `${JSON.stringify(receipt, null, 2)}\n`);
console.log(JSON.stringify(receipt));
