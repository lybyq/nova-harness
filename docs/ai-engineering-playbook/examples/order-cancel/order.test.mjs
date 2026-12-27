/** 同一套验收断言用于旧实现与修正实现；版本开关只选择被测模块。 */
import test from 'node:test';
import assert from 'node:assert/strict';
const variant = process.env.ORDER_IMPLEMENTATION ?? 'after';
if (!['before', 'after'].includes(variant)) throw new Error('未知被测版本');
const { cancelOrder } = await import(variant === 'before' ? './order.before.mjs' : './order.mjs');
const now = '2026-10-18T09:00:00.000Z';
const base = Object.freeze({ id: 'order-1', ownerId: 'alice', status: 'CREATED', cancelledAt: null });

test('AC-01 未登录不能取消', () => {
  assert.equal(cancelOrder(base, null, now).status, 401);
});
test('AC-01 查不到订单时仍优先验证登录态', () => {
  assert.equal(cancelOrder(null, null, now).status, 401);
});
test('AC-02 不存在返回 404', () => {
  assert.deepEqual(cancelOrder(null, 'alice', now), { status: 404 });
});
test('AC-02 别人的订单与不存在一致，不返回订单详情', () => {
  assert.deepEqual(cancelOrder(base, 'bob', now), { status: 404 });
});
test('AC-03 本人 CREATED 正常取消并生成一条领域事件', () => {
  assert.deepEqual(cancelOrder(base, 'alice', now), {
    status: 200,
    order: { ...base, status: 'CANCELLED', cancelledAt: now },
    events: [{ type: 'OrderCancelled', orderId: 'order-1' }],
  });
});
test('AC-03 不就地修改输入快照', () => {
  cancelOrder(base, 'alice', now);
  assert.equal(base.status, 'CREATED');
  assert.equal(base.cancelledAt, null);
});
test('AC-04 重复取消保留原取消时间并且无新增事件', () => {
  const cancelled = { ...base, status: 'CANCELLED', cancelledAt: '2026-10-17T10:00:00.000Z' };
  assert.deepEqual(cancelOrder(cancelled, 'alice', now), { status: 200, order: cancelled, events: [] });
});
test('AC-04 已取消订单仍然需要校验所有权', () => {
  assert.deepEqual(cancelOrder({ ...base, status: 'CANCELLED' }, 'bob', now), { status: 404 });
});
test('AC-05 已发货拒绝且不携带新事件或结果订单', () => {
  assert.deepEqual(cancelOrder({ ...base, status: 'SHIPPED' }, 'alice', now), { status: 409 });
});
test('未知状态不能默认放行取消', () => {
  assert.deepEqual(cancelOrder({ ...base, status: 'UNKNOWN' }, 'alice', now), { status: 409 });
});
