/** 可控 Promise 模拟乱序响应；不靠 setTimeout 碰运气。 */
import { effectScope, nextTick, shallowRef } from 'vue';
import { expect, it, vi } from 'vitest';
import type { TicketApi } from './api.js';
import type { TicketPage } from '../../shared/contracts.js';
const { useTickets } = process.env.WORKSHOP_LEGACY === '1' ? await import('../../legacy/useTickets.before.js') : await import('./useTickets.js');
it('FE-01 后发搜索先返回，旧结果不能覆盖最新结果', async () => {
  const pending: ((value: TicketPage) => void)[] = [];
  const api: TicketApi = { list: vi.fn(() => new Promise((resolve) => pending.push(resolve))), create: vi.fn(), move: vi.fn(), audits: vi.fn() };
  const scope = effectScope();
  const state = scope.run(() => useTickets(api, shallowRef('demo-alice')))!;
  try {
    state.query.q = '新关键词'; await nextTick();
    expect(pending).toHaveLength(2);
    pending[1]!({ items: [], total: 2, page: 1, pageSize: 5 }); await nextTick(); await nextTick();
    pending[0]!({ items: [], total: 99, page: 1, pageSize: 5 }); await nextTick(); await nextTick();
    expect(state.page.value.total).toBe(2);
  } finally { scope.stop(); }
});
