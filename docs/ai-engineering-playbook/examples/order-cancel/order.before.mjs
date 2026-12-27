/**
 * 故意错误的历史行为：用来演示验收测试如何暴露业务缺陷，禁止用于业务服务。
 * @param {object|null} order 订单快照。
 * @param {string|null} actorId 演示中未正确使用的身份。
 * @param {string} now 固定时钟。
 * @returns {object} 包含错误取消决策的结果。
 */
export function cancelOrder(order, actorId, now) {
  if (!order) return { status: 404 };
  return {
    status: 200,
    order: { ...order, status: 'CANCELLED', cancelledAt: now },
    events: [{ type: 'OrderCancelled', orderId: order.id }],
  };
}
