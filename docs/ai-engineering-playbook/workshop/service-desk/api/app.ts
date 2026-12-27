/** 真实 Nest HTTP 入口；演示身份仅限本机教学，不是企业登录方案。 */
import 'reflect-metadata';
import { Body, Controller, Get, Headers, Inject, Module, Param, Patch, Post, Query, UnauthorizedException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Principal } from '../shared/contracts.js';
import { TicketStore } from './ticket.store.js';
import { TicketService } from './ticket.service.js';
const users: Record<string, Principal> = {
  'demo-alice': { userId: 'alice', tenantId: 'alpha', role: 'operator' },
  'demo-bob': { userId: 'bob', tenantId: 'alpha', role: 'viewer' },
  'demo-ivy': { userId: 'ivy', tenantId: 'beta', role: 'operator' },
};
/** @param authorization 本地教学 bearer；生产应替换为可信会话／OIDC Guard。 @returns 服务端定义的身份，不接受请求体中的租户声明。 */
function principal(authorization?: string): Principal {
  if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('请使用有效教学账号');
  const key = authorization.slice('Bearer '.length);
  const user = Object.hasOwn(users, key) ? users[key] : undefined;
  if (!user) throw new UnauthorizedException('请使用有效教学账号');
  return user;
}

@Controller('api/tickets')
class TicketController {
  constructor(@Inject(TicketService) private readonly service: TicketService) {}
  /** 列表查询，租户来源是服务端身份。 */
  @Get() list(@Headers('authorization') auth: string | undefined, @Query() query: Record<string, string>) { return this.service.list(principal(auth), query); }
  /** 创建工单，重复请求由幂等键识别。 */
  @Post() create(@Headers('authorization') auth: string | undefined, @Body() body: unknown) { return this.service.create(principal(auth), body); }
  /** 仅允许当前版本沿定义状态机向前流转。 */
  @Patch(':id/status') move(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: unknown) { return this.service.move(principal(auth), id, body); }
  /** 审计详情执行相同的租户可见性校验。 */
  @Get(':id/audits') audits(@Headers('authorization') auth: string | undefined, @Param('id') id: string) { return this.service.audits(principal(auth), id); }
}

/** @param path SQLite 文件路径。 @returns 尚未监听端口的 Nest 应用及连接，测试可使用随机端口。 */
export async function createApp(path = ':memory:') {
  const store = new TicketStore(path);
  const service = new TicketService(store);
  @Module({ controllers: [TicketController], providers: [{ provide: TicketService, useValue: service }] })
  class TicketModule {}
  const app = await NestFactory.create<NestExpressApplication>(TicketModule, { logger: false, bodyParser: false });
  app.useBodyParser('json', { limit: '32kb' });
  return { app, store, service };
}
