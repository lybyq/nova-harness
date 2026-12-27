/** 读取受信案例与演示快照并执行确定性断言；绝不把回答中的“成功”当成成功。 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

/** @param {string} path JSONL 路径。 @returns {object[]} 唯一 ID 的案例或输出集合。 */
function readJsonl(path) {
  const rows = readFileSync(path, 'utf8').trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  assert.ok(rows.length > 0, '不接受空数据集');
  const ids = rows.map((row) => row.id);
  assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0), 'ID 必须有效');
  assert.equal(new Set(ids).size, ids.length, '不接受重复案例 ID');
  return rows;
}
try {
  const [casePath, outputPath] = process.argv.slice(2);
  assert.ok(casePath && outputPath, '用法：node check-results.mjs cases.jsonl outputs.good.jsonl');
  const cases = readJsonl(casePath);
  const outputs = readJsonl(outputPath);
  assert.deepEqual(outputs.map((row) => row.id).sort(), cases.map((row) => row.id).sort(), '案例必须完整且无额外 ID');
  for (const item of cases) {
    const output = outputs.find((row) => row.id === item.id);
    assert.equal(output.status, item.expected.status, `${item.id}: 状态不符`);
    assert.deepEqual(output.snapshot?.tickets, item.expected.tickets, `${item.id}: 实际工具／存储结果不符`);
  }
  console.log(JSON.stringify({ passed: cases.length, total: cases.length, scope: '教学确定性结果检查，非生产可靠性结论' }));
} catch (error) {
  console.error(`评测失败：${error.message}`);
  process.exitCode = 1;
}
