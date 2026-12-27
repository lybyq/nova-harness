/** 两个独立连接指向同一文件，验证旧版本不能被第二个 Service 覆盖；不是多进程压测。 */
import { mkdirSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { TicketStore } from './ticket.store.js';
import { TicketService } from './ticket.service.js';
it('两个连接共享约束，第二个旧版本写失败', () => {
  const dataRoot = resolve('.data'); mkdirSync(dataRoot, { recursive: true });
  const folder = mkdtempSync(resolve(dataRoot, 'connection-')); const path = resolve(folder, 'test.sqlite');
  const first = new TicketStore(path); const second = new TicketStore(path);
  try {
    const actor = { userId: 'alice', tenantId: 'alpha', role: 'operator' as const };
    const ticket = new TicketService(first).create(actor, { title: '两个连接测试', description: '检查不同连接不能覆盖旧版本', priority: 'NORMAL', requestKey: randomUUID() });
    new TicketService(first).move(actor, ticket.id, { status: 'IN_PROGRESS', version: 1 });
    expect(() => new TicketService(second).move(actor, ticket.id, { status: 'DONE', version: 1 })).toThrow('其他人修改');
    expect(second.find(ticket.id, 'alpha')).toMatchObject({ version: 2, status: 'IN_PROGRESS' });
  } finally { first.close(); second.close(); unlinkSync(path); rmdirSync(folder); }
});
