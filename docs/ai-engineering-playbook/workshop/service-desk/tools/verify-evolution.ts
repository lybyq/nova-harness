/** 对同一验收先跑旧实现，再跑现实现；确认 Red 来自断言，不能用环境故障替代。 */
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
for (const legacy of ['1', '0']) {
  const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.config.ts', 'api/tenant-filter.test.ts', 'web/tickets/search-race.test.ts'], { env: { ...process.env, WORKSHOP_LEGACY: legacy }, encoding: 'utf8', timeout: 45000 });
  if (result.error) throw result.error;
  const output = result.stdout + result.stderr;
  assert.equal(result.status, legacy === '1' ? 1 : 0, output);
  if (legacy === '1') { assert.match(output, /AssertionError/); assert.doesNotMatch(output, /Cannot find|SyntaxError|Failed to load/); }
  console.log(`${legacy === '1' ? 'RED 旧版本业务断言失败' : 'GREEN 当前实现通过'}，退出码 ${result.status}`);
}
