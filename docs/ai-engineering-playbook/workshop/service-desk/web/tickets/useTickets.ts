/** 工单状态与副作用：竞态保护、筛选翻页、错误保留、写入后刷新和身份切换。 */
import { computed, onScopeDispose, reactive, readonly, shallowRef, watch, type Ref } from 'vue';
import { ApiError, type TicketApi } from './api.js';
import type { CreateTicket, Ticket, TicketPage } from '../../shared/contracts.js';

/** @param api 可注入 HTTP 适配器，测试提供受控 Promise。 @param session 当前账号，变化时清空旧数据。 @returns 只读结果、受控查询与明确操作。 */
export function useTickets(api: TicketApi, session: Ref<string>) {
  const query = reactive({ q: '', status: 'ALL', page: 1, pageSize: 5 });
  const page = shallowRef<TicketPage>({ items: [], total: 0, page: 1, pageSize: 5 });
  const loading = shallowRef(false);
  const writing = shallowRef(false);
  const error = shallowRef('');
  const feedback = shallowRef('');
  const savedCount = shallowRef(0);
  let sequence = 0;
  let controller: AbortController | undefined;
  const pages = computed(() => Math.max(1, Math.ceil(page.value.total / query.pageSize)));

  /** 取消旧请求并忽略迟到结果，不能依赖服务器一定遵守 abort。 */
  async function load(): Promise<void> {
    controller?.abort();
    const current = ++sequence;
    const request = new AbortController(); controller = request;
    loading.value = true; error.value = '';
    try {
      const result = await api.list({ ...query }, request.signal);
      if (current === sequence && !request.signal.aborted) page.value = result;
    } catch (reason) {
      if (current === sequence && !request.signal.aborted) error.value = reason instanceof Error ? reason.message : '加载失败，请重试';
    } finally { if (current === sequence) loading.value = false; }
  }
  watch(() => [query.q, query.status, session.value], () => { query.page = 1; }, { flush: 'sync' });
  watch(session, () => { page.value = { items: [], total: 0, page: 1, pageSize: query.pageSize }; feedback.value = ''; });
  watch(() => JSON.stringify([query.q, query.status, query.page, session.value]), () => void load(), { immediate: true });
  onScopeDispose(() => { ++sequence; controller?.abort(); });

  /** @param input 已验证表单数据；请求失败时不重置表单与幂等键。 */
  async function create(input: CreateTicket): Promise<void> {
    if (writing.value) return;
    writing.value = true; feedback.value = '';
    const actor = session.value;
    try {
      await api.create(input);
      if (actor !== session.value) return;
      savedCount.value++; feedback.value = '工单已创建'; await load();
    } catch (reason) { if (actor === session.value) feedback.value = reason instanceof Error ? reason.message : '创建失败，内容已保留'; }
    finally { writing.value = false; }
  }
  /** @param ticket 用户看到的版本快照。 @param status 目标状态；409 后刷新但绝不自动覆盖重试。 */
  async function move(ticket: Ticket, status: string): Promise<void> {
    if (writing.value) return;
    writing.value = true; feedback.value = '';
    const actor = session.value;
    try {
      await api.move(ticket.id, ticket.version, status);
      if (actor !== session.value) return;
      feedback.value = '状态已更新'; await load();
    } catch (reason) {
      if (actor !== session.value) return;
      feedback.value = reason instanceof Error ? reason.message : '更新失败';
      if (reason instanceof ApiError && reason.status === 409) await load();
    } finally { writing.value = false; }
  }
  return { query, page: readonly(page), loading: readonly(loading), writing: readonly(writing), error: readonly(error), feedback: readonly(feedback), savedCount: readonly(savedCount), pages, load, create, move };
}
