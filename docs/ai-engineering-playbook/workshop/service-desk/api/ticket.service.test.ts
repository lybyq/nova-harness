/** 用真实 SQLite 检查权限、幂等、版本和事务，关键数据操作不使用 Mock 替代。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { TicketStore } from './ticket.store.js';
import { TicketService } from './ticket.service.js';
import type { Principal } from '../shared/contracts.js';
const alice: Principal = { userId: 'alice', tenantId: 'alpha', role: 'operator' };
const ivy: Principal = { userId: 'ivy', tenantId: 'beta', role: 'operator' };
const bob: Principal = { userId: 'bob', tenantId: 'alpha', role: 'viewer' };
let store: TicketStore;
let service: TicketService;
const draft = () => ({ title: '修复知识库搜索', description: '输入标题关键词后返回了错误结果', priority: 'HIGH', requestKey: randomUUID() });
beforeEach(() => { store = new TicketStore(); service = new TicketService(store); });
afterEach(() => { vi.restoreAllMocks(); store.close(); });

describe('创建与租户边界', () => {
  it('合法创建写工单和审计，租户来自服务端身份', () => {
    const ticket = service.create(alice, draft());
    expect(ticket).toMatchObject({ tenantId: 'alpha', status: 'OPEN', version: 1, createdBy: 'alice' });
    expect(service.audits(alice, ticket.id)).toHaveLength(1);
  });
  it('只读账号不能通过直接调用绕过 UI', () => { expect(() => service.create(bob, draft())).toThrow('当前账号只读'); });
  it('拒绝客户端注入 tenantId', () => { expect(() => service.create(alice, { ...draft(), tenantId: 'beta' })).toThrow('参数不合法'); });
  it('标题过短被服务器拒绝', () => { expect(() => service.create(alice, { ...draft(), title: 'a' })).toThrow('参数不合法'); });
  it('同一幂等键相同内容不重复创建或追加审计', () => {
    const input = draft(); const one = service.create(alice, input); const two = service.create(alice, input);
    expect(two.id).toBe(one.id); expect(service.list(alice, {}).total).toBe(1); expect(service.audits(alice, one.id)).toHaveLength(1);
  });
  it('同一幂等键不同内容不能覆盖原数据', () => {
    const input = draft(); service.create(alice, input);
    expect(() => service.create(alice, { ...input, title: '换了业务内容' })).toThrow('幂等键');
  });
  it('不同租户可以使用同一幂等键而不串单', () => {
    const input = draft(); expect(service.create(alice, input).id).not.toBe(service.create(ivy, input).id);
  });
  it('按条件筛选后再分页，不把其他状态计入总数', () => {
    const a = service.create(alice, draft()); service.create(alice, { ...draft(), title: '另一个合法标题' }); service.move(alice, a.id, { status: 'IN_PROGRESS', version: 1 });
    const result = service.list(alice, { status: 'OPEN', pageSize: '1' }); expect(result.total).toBe(1); expect(result.items[0]?.status).toBe('OPEN');
  });
});
describe('流转与原子性', () => {
  it('状态按 OPEN→IN_PROGRESS→DONE 流转，版本逐次递增', () => {
    const a = service.create(alice, draft()); const b = service.move(alice, a.id, { status: 'IN_PROGRESS', version: 1 });
    const c = service.move(alice, a.id, { status: 'DONE', version: 2 }); expect(b.version).toBe(2); expect(c.version).toBe(3); expect(service.audits(alice, a.id)).toHaveLength(3);
  });
  it('不允许 OPEN 直接 DONE', () => { const a = service.create(alice, draft()); expect(() => service.move(alice, a.id, { status: 'DONE', version: 1 })).toThrow('不允许'); });
  it('过期版本不会覆盖更新', () => {
    const a = service.create(alice, draft()); service.move(alice, a.id, { status: 'IN_PROGRESS', version: 1 });
    expect(() => service.move(alice, a.id, { status: 'DONE', version: 1 })).toThrow('其他人修改'); expect(store.find(a.id, 'alpha')?.status).toBe('IN_PROGRESS');
  });
  it('其他租户不能修改或查看审计', () => {
    const a = service.create(alice, draft()); expect(() => service.move(ivy, a.id, { status: 'IN_PROGRESS', version: 1 })).toThrow('不存在'); expect(() => service.audits(ivy, a.id)).toThrow('不存在');
  });
  it('审计写入失败，工单更新一起回滚', () => {
    const a = service.create(alice, draft()); vi.spyOn(store, 'appendAudit').mockImplementationOnce(() => { throw new Error('模拟审计存储故障'); });
    expect(() => service.move(alice, a.id, { status: 'IN_PROGRESS', version: 1 })).toThrow('存储故障'); expect(store.find(a.id, 'alpha')).toMatchObject({ status: 'OPEN', version: 1 }); expect(service.audits(alice, a.id)).toHaveLength(1);
  });
  it('创建时审计故障，工单与幂等记录全部回滚', () => {
    vi.spyOn(store, 'appendAudit').mockImplementationOnce(() => { throw new Error('模拟故障'); }); expect(() => service.create(alice, draft())).toThrow('模拟故障');
    expect(service.list(alice, {}).total).toBe(0); expect(store.db.prepare('SELECT COUNT(*) AS n FROM requests').get()).toMatchObject({ n: 0 });
  });
});
