/** 前后端共同约定的类型；服务端仍然校验不可信 HTTP 输入。 */
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE';
export interface Ticket { id: string; tenantId: string; title: string; description: string; status: TicketStatus; priority: 'NORMAL' | 'HIGH'; version: number; createdBy: string; updatedAt: string; }
export interface TicketPage { items: Ticket[]; total: number; page: number; pageSize: number; }
export interface CreateTicket { title: string; description: string; priority: 'NORMAL' | 'HIGH'; requestKey: string; }
export interface Audit { id: string; ticketId: string; tenantId: string; actorId: string; action: string; createdAt: string; }
export interface Principal { userId: string; tenantId: string; role: 'operator' | 'viewer'; }
