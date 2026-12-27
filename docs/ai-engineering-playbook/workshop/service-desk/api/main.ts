/** 本地开发与编译后启动入口；仅监听回环地址，不将教学账号暴露到公司网络。 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app.js';
mkdirSync(resolve('.data'), { recursive: true });
const { app, store } = await createApp(resolve('.data/tickets.sqlite'));
for (const [token, title, description] of [
  ['alpha', '知识库搜索响应慢', '筛选长文本时响应超过预期，需要补上查询分析。'],
  ['alpha', '需求看板增加负责人', '希望在迭代中更清楚地找到处理人和当前状态。'],
  ['beta', '内部接口字段校验', '此条工单属于 beta 租户，alpha 用户不应看见。'],
]) {
  if (!store.db.prepare('SELECT id FROM tickets WHERE title=? AND tenantId=?').get(title, token)) {
    const { randomUUID } = await import('node:crypto');
    store.db.prepare('INSERT INTO tickets VALUES (?,?,?,?,?,?,?,?,?)').run(randomUUID(), token, title, description, 'OPEN', 'NORMAL', 1, 'seed', '2026-10-18T00:00:00.000Z');
  }
}
await app.listen(Number(process.env.PORT ?? 4318), '127.0.0.1');
console.log('教学 API 已启动：http://127.0.0.1:4318/api/tickets（仅本机）');
let closing = false;
/** 关闭连接，不删除教学数据。 */
async function close() { if (closing) return; closing = true; await app.close(); store.close(); }
process.once('SIGINT', () => void close());
process.once('SIGTERM', () => void close());
