/** 故意错误的旧列表实现：旧响应可覆盖新响应；不是正式页面使用的模块。 */
import { reactive, shallowRef, watch, type Ref } from 'vue';
import type { TicketPage } from '../shared/contracts.js';
import type { TicketApi } from '../web/tickets/api.js';
/** @param api 测试 API。 @param session 当前身份。 @returns 缺少竞态控制的旧列表状态。 */
export function useTickets(api: TicketApi, session: Ref<string>) {
  const query = reactive({ q: '', status: 'ALL', page: 1, pageSize: 5 });
  const page = shallowRef<TicketPage>({ items: [], total: 0, page: 1, pageSize: 5 });
  async function load() { page.value = await api.list({ ...query }, new AbortController().signal); }
  watch(() => JSON.stringify([query.q, query.status, session.value]), () => void load(), { immediate: true });
  return { query, page, load };
}
