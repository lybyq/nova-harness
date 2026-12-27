/** 工单用例层：租户隔离、输入校验、幂等创建和受限状态流转。 */
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { createHash, randomUUID } from 'node:crypto';
import { TicketStore } from './ticket.store.js';
import type { Audit, Principal, Ticket, TicketPage, TicketStatus } from '../shared/contracts.js';
const createSchema = z.object({ title: z.string().trim().min(3).max(80), description: z.string().trim().min(5).max(2000), priority: z.enum(['NORMAL', 'HIGH']), requestKey: z.string().uuid() }).strict();
const moveSchema = z.object({ version: z.number().int().positive(), status: z.enum(['IN_PROGRESS', 'DONE']) }).strict();
const querySchema = z.object({ q: z.string().trim().max(80).default(''), status: z.enum(['ALL', 'OPEN', 'IN_PROGRESS', 'DONE']).default('ALL'), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(20).default(5) }).strict();
const nextStatus: Partial<Record<TicketStatus, TicketStatus>> = { OPEN: 'IN_PROGRESS', IN_PROGRESS: 'DONE' };

/** @param schema 服务端 schema。 @param input 未信任输入。 @returns 已校验数据，失败抛出 400。 */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException('参数不合法，请检查长度、字段和值');
  return result.data;
}

export class TicketService {
  /** @param store 该用例使用的数据库连接与事务适配器。 */
  constructor(readonly store: TicketStore) {}
  /** @param actor 服务端已验证身份。 @param query HTTP 查询参数。 @returns 当前租户的稳定分页结果。 */
  list(actor: Principal, query: unknown): TicketPage {
    const input = parse(querySchema, query);
    const conditions = ['tenantId=?'];
    const args: (string | number)[] = [actor.tenantId];
    if (input.q) { conditions.push("title LIKE ? ESCAPE '\\'"); args.push(`%${input.q.replace(/[\\%_]/g, '\\$&')}%`); }
    if (input.status !== 'ALL') { conditions.push('status=?'); args.push(input.status); }
    const where = conditions.join(' AND ');
    const count = this.store.db.prepare(`SELECT COUNT(*) AS total FROM tickets WHERE ${where}`).get(...args) as { total: number };
    const items = this.store.db.prepare(`SELECT * FROM tickets WHERE ${where} ORDER BY updatedAt DESC,id DESC LIMIT ? OFFSET ?`).all(...args, input.pageSize, (input.page - 1) * input.pageSize) as unknown as Ticket[];
    return { items, total: count.total, page: input.page, pageSize: input.pageSize };
  }
  /** @param actor 服务端身份。 @param body 创建输入，不能包含租户或用户覆盖字段。 @returns 同一工单的当前快照；同键不同内容返回 409。 */
  create(actor: Principal, body: unknown): Ticket {
    this.requireWriter(actor);
    const input = parse(createSchema, body);
    const fingerprint = createHash('sha256').update(JSON.stringify([input.title, input.description, input.priority])).digest('hex');
    return this.store.transaction(() => {
      const existing = this.store.db.prepare('SELECT ticketId,fingerprint FROM requests WHERE tenantId=? AND actorId=? AND requestKey=?').get(actor.tenantId, actor.userId, input.requestKey) as { ticketId: string; fingerprint: string } | undefined;
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new ConflictException('幂等键已用于其他内容，请重新创建');
        const ticket = this.store.find(existing.ticketId, actor.tenantId);
        if (!ticket) throw new Error('幂等记录引用的工单缺失');
        return ticket;
      }
      const ticket: Ticket = { id: randomUUID(), tenantId: actor.tenantId, title: input.title, description: input.description, priority: input.priority, status: 'OPEN', version: 1, createdBy: actor.userId, updatedAt: new Date().toISOString() };
      this.store.db.prepare('INSERT INTO tickets VALUES (?,?,?,?,?,?,?,?,?)').run(ticket.id, ticket.tenantId, ticket.title, ticket.description, ticket.status, ticket.priority, ticket.version, ticket.createdBy, ticket.updatedAt);
      this.store.db.prepare('INSERT INTO requests VALUES (?,?,?,?,?)').run(actor.tenantId, actor.userId, input.requestKey, fingerprint, ticket.id);
      this.store.appendAudit({ ticketId: ticket.id, tenantId: actor.tenantId, actorId: actor.userId, action: 'CREATE', createdAt: ticket.updatedAt });
      return ticket;
    });
  }
  /** @param actor 服务端身份。 @param id 工单编号。 @param body 状态与期望版本。 @returns 已提交的新版本；过期版本或非法流转返回 409。 */
  move(actor: Principal, id: string, body: unknown): Ticket {
    this.requireWriter(actor);
    const input = parse(moveSchema, body);
    return this.store.transaction(() => {
      const current = this.store.find(id, actor.tenantId);
      if (!current) throw new NotFoundException('工单不存在');
      if (nextStatus[current.status] !== input.status) throw new ConflictException('不允许此状态流转，请刷新后重试');
      const updatedAt = new Date().toISOString();
      const result = this.store.db.prepare('UPDATE tickets SET status=?,version=version+1,updatedAt=? WHERE id=? AND tenantId=? AND version=? AND status=?').run(input.status, updatedAt, id, actor.tenantId, input.version, current.status);
      if (result.changes !== 1) throw new ConflictException('工单已被其他人修改，请刷新后重试');
      this.store.appendAudit({ ticketId: id, tenantId: actor.tenantId, actorId: actor.userId, action: `${current.status}->${input.status}`, createdAt: updatedAt });
      return { ...current, status: input.status, version: current.version + 1, updatedAt };
    });
  }
  /** @param actor 服务端身份。 @param id 工单编号。 @returns 仅该租户可见工单的审计记录。 */
  audits(actor: Principal, id: string): Audit[] {
    if (!this.store.find(id, actor.tenantId)) throw new NotFoundException('工单不存在');
    return this.store.db.prepare('SELECT * FROM audits WHERE ticketId=? AND tenantId=? ORDER BY rowid').all(id, actor.tenantId) as unknown as Audit[];
  }
  /** @param actor 已验证身份；UI 禁用不是权限依据。 */
  private requireWriter(actor: Principal): void { if (actor.role !== 'operator') throw new ForbiddenException('当前账号只读'); }
}
