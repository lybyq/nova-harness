/**
 * 计算取消决策；不访问持久化、不发送消息，实际服务需在事务内使用锁后的快照。
 * @param {object|null} order 当前订单快照。
 * @param {string|null} actorId 服务端已验证的身份，不得相信客户端直接声明。
 * @param {string} now 可注入的时钟，采用已校验的 ISO 时间。
 * @returns {object} HTTP 语义状态、订单结果及本次新增领域事件。
 */
export function cancelOrder(order, actorId, now) {
  if (!actorId) return { status: 401 };
  if (!order || order.ownerId !== actorId) return { status: 404 };
  if (order.status === 'CANCELLED') return { status: 200, order, events: [] };
  if (order.status !== 'CREATED') return { status: 409 };
  return {
    status: 200,
    order: { ...order, status: 'CANCELLED', cancelledAt: now },
    events: [{ type: 'OrderCancelled', orderId: order.id }],
  };
}
