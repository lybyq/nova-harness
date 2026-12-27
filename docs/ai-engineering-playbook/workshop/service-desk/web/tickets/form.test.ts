/** 使用 Vue 官方挂载 API 与 DOM 事件检查用户行为，不读组件私有变量。 */
import { createApp, nextTick } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import TicketCreateForm from './TicketCreateForm.vue';
import type { CreateTicket } from '../../shared/contracts.js';
const cleanup: (() => void)[] = [];
afterEach(() => { cleanup.splice(0).forEach((fn) => fn()); });
function mount(busy = false) {
  const events: CreateTicket[] = [];
  const el = document.createElement('div'); document.body.append(el);
  const app = createApp(TicketCreateForm, { busy, readonly: false, savedCount: 0, onSubmit: (value: CreateTicket) => events.push(value) }); app.mount(el);
  cleanup.push(() => { app.unmount(); el.remove(); });
  return { el, events };
}
async function enter(el: HTMLElement, label: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
  input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
}
it('FE-02 无效输入显示提示，不发提交事件', async () => {
  const { el, events } = mount(); el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); await nextTick(); expect(events).toHaveLength(0); expect(el.querySelector('[role=alert]')?.textContent).toContain('标题至少');
});
it('FE-03 同内容重试沿用幂等键，改内容会换键', async () => {
  const { el, events } = mount(); await enter(el, '工单标题', '修复查询接口'); await enter(el, '详细描述', '筛选条件变化后列表展示了旧内容');
  const submit = () => el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  submit(); await nextTick(); submit(); await nextTick(); expect(events).toHaveLength(2); expect(events[0]?.requestKey).toBe(events[1]?.requestKey);
  expect((el.querySelector('[aria-label="工单标题"]') as HTMLInputElement).value).toBe('修复查询接口');
  await enter(el, '工单标题', '修改后的新内容'); submit(); await nextTick(); expect(events[2]?.requestKey).not.toBe(events[0]?.requestKey);
});
it('FE-04 提交中不再发事件且按钮禁用', async () => {
  const { el, events } = mount(true); el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); await nextTick(); expect(events).toHaveLength(0); expect(el.querySelector('button')?.disabled).toBe(true);
});
