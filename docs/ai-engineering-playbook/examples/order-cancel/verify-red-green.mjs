/** 实际运行相同验收测试，验证旧实现业务断言失败、修正实现通过；不改写文件。 */
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const cwd = dirname(fileURLToPath(import.meta.url));

/** @param {string} variant 被测模块版本。 @returns {object} 子进程的真实结果。 */
function run(variant) {
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'order.test.mjs'], {
    cwd, env: { ...process.env, ORDER_IMPLEMENTATION: variant }, encoding: 'utf8', timeout: 15000,
  });
  if (result.error) throw result.error;
  return result;
}
const red = run('before');
assert.equal(red.status, 1, red.stdout + red.stderr);
assert.match(red.stdout, /ERR_ASSERTION/, 'Red 必须来自业务断言，而不是语法或依赖错误');
assert.doesNotMatch(red.stdout + red.stderr, /ERR_MODULE_NOT_FOUND|SyntaxError/);
const green = run('after');
assert.equal(green.status, 0, green.stdout + green.stderr);
assert.match(green.stdout, /# tests 10/);
console.log(JSON.stringify({ red: { exit: red.status, reason: '业务断言失败' }, green: { exit: green.status, tests: 10 }, scope: '纯领域逻辑，非数据库并发验证' }, null, 2));
