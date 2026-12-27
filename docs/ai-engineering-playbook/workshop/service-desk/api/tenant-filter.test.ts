/** 演进验收：环境变量只切被测实现，不改变业务断言。 */
import { expect, it } from 'vitest';
import { TicketStore } from './ticket.store.js';
import { TicketService as CurrentService } from './ticket.service.js';
import { randomUUID } from 'node:crypto';
import type { Principal } from '../shared/contracts.js';
const { TicketService } = process.env.WORKSHOP_LEGACY === '1' ? await import('../legacy/query.before.js') : await import('./ticket.service.js');
it('BE-01 列表不能泄露其他租户，即使标题相同', () => {
  const store = new TicketStore();
  try {
    const writer = new CurrentService(store);
    const actor: Principal = { userId: 'alice', tenantId: 'alpha', role: 'operator' };
    writer.create(actor, { title: '共同的工单标题', description: '同一标题不应该越过租户边界', priority: 'NORMAL', requestKey: randomUUID() });
    writer.create({ ...actor, tenantId: 'beta' }, { title: '共同的工单标题', description: '同一标题不应该越过租户边界', priority: 'NORMAL', requestKey: randomUUID() });
    const result = new TicketService(store).list(actor, {});
    expect(result.total).toBe(1); expect(result.items.every((item) => item.tenantId === 'alpha')).toBe(true);
  } finally { store.close(); }
});
