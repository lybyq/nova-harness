/** 故意有缺陷的旧查询：不按租户过滤；只用于让隔离测试变红。 */
import type { Principal, TicketPage } from '../shared/contracts.js';
import { TicketStore } from '../api/ticket.store.js';
export class TicketService {
  constructor(readonly store: TicketStore) {}
  /** @param actor 被错误忽略的身份。 @param query 旧版本忽略过滤和分页。 @returns 存在数据泄露的结果。 */
  list(actor: Principal, query: unknown): TicketPage {
    const items = this.store.db.prepare('SELECT * FROM tickets').all() as unknown as TicketPage['items'];
    return { items, total: items.length, page: 1, pageSize: 5 };
  }
}
