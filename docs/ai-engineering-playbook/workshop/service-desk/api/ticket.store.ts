/** SQLite 持久化适配器：版本条件更新与审计同事务；不伪装 PostgreSQL 行锁。 */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { Ticket, Audit } from '../shared/contracts.js';

export class TicketStore {
  readonly db: DatabaseSync;
  /** @param path 测试使用 :memory:，本地运行使用独立 SQLite 文件。 */
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;
      CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY, tenantId TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('OPEN','IN_PROGRESS','DONE')), priority TEXT NOT NULL, version INTEGER NOT NULL, createdBy TEXT NOT NULL, updatedAt TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS tickets_scope ON tickets(tenantId, updatedAt DESC, id DESC);
      CREATE TABLE IF NOT EXISTS requests(tenantId TEXT NOT NULL, actorId TEXT NOT NULL, requestKey TEXT NOT NULL, fingerprint TEXT NOT NULL, ticketId TEXT NOT NULL REFERENCES tickets(id), PRIMARY KEY(tenantId,actorId,requestKey));
      CREATE TABLE IF NOT EXISTS audits(id TEXT PRIMARY KEY, ticketId TEXT NOT NULL REFERENCES tickets(id), tenantId TEXT NOT NULL, actorId TEXT NOT NULL, action TEXT NOT NULL, createdAt TEXT NOT NULL);`);
  }
  /** @param operation 同步数据库操作；不能在事务回调中发网络请求或返回 Promise。 @returns 操作结果，失败则回滚。 */
  transaction<T>(operation: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = operation(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  /** @param id 工单编号。 @param tenantId 服务端身份携带的租户。 @returns 当前可见工单或 undefined。 */
  find(id: string, tenantId: string): Ticket | undefined {
    return this.db.prepare('SELECT * FROM tickets WHERE id=? AND tenantId=?').get(id, tenantId) as Ticket | undefined;
  }
  /** @param audit 无 ID 的审计数据，必须与业务变更在同一事务内调用。 */
  appendAudit(audit: Omit<Audit, 'id'>): void {
    this.db.prepare('INSERT INTO audits VALUES (?,?,?,?,?,?)').run(randomUUID(), audit.ticketId, audit.tenantId, audit.actorId, audit.action, audit.createdAt);
  }
  /** 释放本实例连接；测试和应用退出时各自调用。 */
  close(): void { this.db.close(); }
}
