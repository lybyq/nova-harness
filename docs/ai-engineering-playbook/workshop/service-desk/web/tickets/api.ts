/** HTTP 适配层：集中认证、错误映射和输入输出约定，不在组件里拼接口。 */
import type { Audit, CreateTicket, Ticket, TicketPage } from '../../shared/contracts.js';
export interface TicketQuery { q: string; status: string; page: number; pageSize: number; }
export interface TicketApi {
  list(query: TicketQuery, signal: AbortSignal): Promise<TicketPage>;
  create(input: CreateTicket): Promise<Ticket>;
  move(id: string, version: number, status: string): Promise<Ticket>;
  audits(id: string): Promise<Audit[]>;
}
export class ApiError extends Error {
  /** @param status 服务端 HTTP 状态。 @param message 可展示的操作建议。 */
  constructor(readonly status: number, message: string) { super(message); }
}
/** @param token 读取当前教学账号，不在模块初始化时冻结旧账号。 @param base 同源代理接口前缀。 @returns 可替换的 API 接口。 */
export function createTicketApi(token: () => string, base = '/api/tickets'): TicketApi {
  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${base}${path}`, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` } });
    const body = await response.json();
    if (!response.ok) throw new ApiError(response.status, typeof body.message === 'string' ? body.message : `请求失败（${response.status}）`);
    return body as T;
  }
  return {
    list: (query, signal) => request(`?${new URLSearchParams({ q: query.q, status: query.status, page: String(query.page), pageSize: String(query.pageSize) })}`, { signal }),
    create: (input) => request('', { method: 'POST', body: JSON.stringify(input) }),
    move: (id, version, status) => request(`/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ version, status }) }),
    audits: (id) => request(`/${encodeURIComponent(id)}/audits`),
  };
}
