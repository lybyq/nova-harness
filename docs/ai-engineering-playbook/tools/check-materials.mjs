/** 校验离线材料的本地链接、脚本语法、示例和默认失败门禁；不执行业务安装或网络调用。 */
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string} dir 目录。 @returns {Promise<string[]>} 递归文件清单。 */
async function walk(dir) {
  const results = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.data', '.git'].includes(item.name) || item.isSymbolicLink()) continue;
    const path = resolve(dir, item.name);
    results.push(...(item.isDirectory() ? await walk(path) : [path]));
  }
  return results;
}
/** @param {string[]} args Node 参数数组。 @returns {object} 子进程执行结果。 */
function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (result.error) throw result.error;
  return result;
}
const files = await walk(root);
let links = 0;
let syntax = 0;
for (const file of files) {
  const ext = extname(file);
  if (ext === '.md') {
    const text = (await readFile(file, 'utf8')).replace(/```[\s\S]*?```/g, '');
    for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
      const href = match[1];
      if (/^(https?:|mailto:|#)/.test(href)) continue;
      assert.ok(existsSync(resolve(dirname(file), href.split('#')[0])), `本地链接不存在：${relative(root, file)} → ${href}`);
      links++;
    }
  }
  if (ext === '.mjs' || ext === '.js') {
    const result = run(['--check', file]);
    assert.equal(result.status, 0, result.stderr);
    syntax++;
  }
  if (ext === '.jsonl') for (const line of (await readFile(file, 'utf8')).trim().split(/\r?\n/)) JSON.parse(line);
}
const html = await readFile(resolve(root, 'site/index.html'), 'utf8');
assert.doesNotMatch(html, /<(?:script|img|iframe)[^>]+src=["']https?:/i, '阅读器不能加载外部运行资源');
assert.match(html, /connect-src 'none'/);
assert.doesNotMatch(await readFile(resolve(root, 'tools/reader.js'), 'utf8'), /\bfetch\s*\(|XMLHttpRequest|WebSocket/);
for (const script of ['examples/order-cancel/verify-red-green.mjs', 'examples/agent-eval/verify-checker.mjs']) {
  const result = run([script]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const gate = run(['templates/run-project-checks.mjs']);
assert.equal(gate.status, 1);
assert.match(gate.stderr, /尚未接入真实项目检查/);
console.log(JSON.stringify({ status: 'pass', localLinks: links, syntaxFiles: syntax, demos: ['Red/Green 10 tests', 'eval pass + 3 negative fixtures'], defaultGate: 'fail-closed', externalRuntime: 'none' }, null, 2));
