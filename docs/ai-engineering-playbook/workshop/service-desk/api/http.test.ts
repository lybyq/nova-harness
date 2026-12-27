/** 真实 Nest + HTTP + SQLite 集成：认证、输入、分页、并发与审计一起检查。 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
let instance: Awaited<ReturnType<typeof createApp>>;
let base: string;
beforeAll(async () => { instance = await createApp(); await instance.app.listen(0, '127.0.0.1'); base = await instance.app.getUrl(); });
afterAll(async () => { await instance?.app.close(); instance?.store.close(); });
/** @param method HTTP 方法。 @param path API 相对路径。 @param token 教学身份。 @param body 可选输入。 @returns 真实响应。 */
function request(method: string, path = '', token = 'demo-alice', body?: object) {
  return fetch(`${base}/api/tickets${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
it('HTTP 未登录和非法原型键均返回 401', async () => {
  expect((await request('GET', '', '')).status).toBe(401); expect((await request('GET', '', '__proto__')).status).toBe(401);
  expect((await fetch(`${base}/api/tickets`, { headers: { Authorization: 'demo-alice' } })).status).toBe(401);
});
it('HTTP 拒绝过大分页和读者写入', async () => {
  expect((await request('GET', '?pageSize=1000')).status).toBe(400); expect((await request('POST', '', 'demo-bob', {})).status).toBe(403);
  expect((await request('POST', '', 'demo-alice', { title: '大输入测试', description: 'x'.repeat(40000), priority: 'NORMAL', requestKey: randomUUID() })).status).toBe(413);
});
it('同一版本的两个并发 HTTP 更新只成功一次，审计不重复', async () => {
  const input = { title: 'HTTP 并发工单', description: '两个操作员同时尝试开始处理', priority: 'NORMAL', requestKey: randomUUID() };
  const created = await request('POST', '', 'demo-alice', input); expect(created.status).toBe(201);
  const ticket = await created.json();
  const replies = await Promise.all([request('PATCH', `/${ticket.id}/status`, 'demo-alice', { status: 'IN_PROGRESS', version: 1 }), request('PATCH', `/${ticket.id}/status`, 'demo-alice', { status: 'IN_PROGRESS', version: 1 })]);
  expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
  const audits = await (await request('GET', `/${ticket.id}/audits`)).json(); expect(audits).toHaveLength(2);
  expect((await request('GET', `/${ticket.id}/audits`, 'demo-ivy')).status).toBe(404);
  const hidden = await (await request('GET', '?q=HTTP', 'demo-ivy')).json(); expect(hidden.total).toBe(0);
});
