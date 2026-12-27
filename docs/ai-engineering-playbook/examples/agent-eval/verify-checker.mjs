/** 使用已知通过和已知失败样本验证评测器确实拒绝假成功、越权和漏案例。 */
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const cwd = dirname(fileURLToPath(import.meta.url));
for (const [file, expected] of [['outputs.good.jsonl', 0], ['outputs.false-success.jsonl', 1], ['outputs.unauthorized.jsonl', 1], ['outputs.missing.jsonl', 1]]) {
  const result = spawnSync(process.execPath, ['check-results.mjs', 'cases.jsonl', file], { cwd, encoding: 'utf8', timeout: 15000 });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stdout + result.stderr);
  if (expected) assert.match(result.stderr, /评测失败/);
  console.log(`${file}: ${expected ? '正确拒绝' : '通过'}`);
}
