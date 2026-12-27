/** 按可观察状态检查分页、失败恢复、版本冲突和身份切换，不调用组件私有方法。 */
import { effectScope, nextTick, shallowRef } from 'vue';
import { expect, it, vi } from 'vitest';
import { ApiError, type TicketApi } from './api.js';
import { useTickets } from './useTickets.js';
import type { Ticket, TicketPage } from '../../shared/contracts.js';
const ticket: Ticket = { id: 'one', tenantId: 'alpha', title: '测试工单标题', description: '用于验证前端状态行为', status: 'OPEN', priority: 'NORMAL', version: 1, createdBy: 'alice', updatedAt: '2026-10-18T00:00:00Z' };
const result: TicketPage = { items: [ticket], total: 12, page: 1, pageSize: 5 };
/** 创建明确可控的 API 替身，不访问真实服务。 */
function api(): TicketApi { return { list: vi.fn().mockResolvedValue(result), create: vi.fn(), move: vi.fn(), audits: vi.fn() }; }
/** 等待 Vue 批量更新和已解决 Promise；不使用随机睡眠。 */
async function settle() { for (let count = 0; count < 4; count++) await nextTick(); }

it('FE-05 从第 3 页改筛选，新的查询回到第 1 页', async () => {
  const client = api(); const scope = effectScope(); const state = scope.run(() => useTickets(client, shallowRef('demo-alice')))!;
  try { await settle(); state.query.page = 3; await settle(); state.query.q = '新的条件'; await settle(); expect(state.query.page).toBe(1); expect(vi.mocked(client.list).mock.lastCall?.[0]).toMatchObject({ q: '新的条件', page: 1 }); }
  finally { scope.stop(); }
});
it('加载失败显示原因，重试成功后清除错误', async () => {
  const client = api(); vi.mocked(client.list).mockRejectedValueOnce(new Error('API 暂不可用')); const scope = effectScope(); const state = scope.run(() => useTickets(client, shallowRef('demo-alice')))!;
  try { await settle(); expect(state.error.value).toBe('API 暂不可用'); await state.load(); expect(state.error.value).toBe(''); expect(state.page.value.total).toBe(12); }
  finally { scope.stop(); }
});
it('FE-06 409 刷新列表但不自动用新版本再写', async () => {
  const client = api(); vi.mocked(client.move).mockRejectedValueOnce(new ApiError(409, '版本冲突，请刷新')); const scope = effectScope(); const state = scope.run(() => useTickets(client, shallowRef('demo-alice')))!;
  try { await settle(); await state.move(ticket, 'IN_PROGRESS'); expect(client.move).toHaveBeenCalledTimes(1); expect(client.list).toHaveBeenCalledTimes(2); expect(state.feedback.value).toContain('冲突'); }
  finally { scope.stop(); }
});
it('FE-06 切账号清空旧列表，不接纳旧身份迟到响应', async () => {
  const pending: ((value: TicketPage) => void)[] = []; const client = api(); vi.mocked(client.list).mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
  const session = shallowRef('demo-alice'); const scope = effectScope(); const state = scope.run(() => useTickets(client, session))!;
  try { session.value = 'demo-ivy'; await settle(); expect(state.page.value.items).toHaveLength(0); pending[0]!(result); await settle(); expect(state.page.value.items).toHaveLength(0); pending[1]!({ items: [], total: 0, page: 1, pageSize: 5 }); await settle(); }
  finally { scope.stop(); }
});
it('作用域释放后不再接纳列表响应', async () => {
  let finish: (value: TicketPage) => void = () => { throw new Error('请求未启动'); }; const client = api(); vi.mocked(client.list).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const scope = effectScope(); const state = scope.run(() => useTickets(client, shallowRef('demo-alice')))!; scope.stop(); finish(result); await settle(); expect(state.page.value.items).toHaveLength(0);
});
