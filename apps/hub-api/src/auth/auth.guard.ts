import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PUBLIC_ROUTE } from './public.decorator.js';

/** 与管理令牌隔离的只读权限，仅开放已发布设计和角色目录。 */
export const PUBLISHED_READ = Symbol('PUBLISHED_READ');

/** 开发 Token Bearer 守卫；生产可在不改 Controller 的前提下替换为 OIDC。 */
@Injectable()
/** 开发 Token Bearer 守卫；生产可在不改业务 Controller 的情况下替换为 OIDC 守卫。 */
export class AuthGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const scope = this.reflector.get<string | undefined>(PUBLISHED_READ, context.getHandler());
    // 内网首阶段默认免登录；需要恢复保护时只需设置 NOVA_HUB_AUTH_ENABLED=true。
    if (process.env.NOVA_HUB_AUTH_ENABLED !== 'true') {
      if (scope === 'session-plan') throw new UnauthorizedException('会话规划必须启用 Hub 鉴权');
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const expected = process.env.NOVA_HUB_DEV_TOKEN;
    if (!expected) {
      throw new UnauthorizedException('Hub authentication is not configured');
    }
    const request = context.switchToHttp().getRequest<Request>();
    const value = request.headers.authorization;
    const reader = process.env.NOVA_HUB_READER_TOKEN;
    const runtime = process.env.NOVA_HUB_RUNTIME_TOKEN;
    const planner = process.env.NOVA_HUB_PLANNER_TOKEN;
    if (planner && value === `Bearer ${planner}`) {
      if (planner === expected || planner === reader || planner === runtime)
        throw new UnauthorizedException('Planner credentials must be distinct');
      if (scope === 'session-plan' && request.method === 'POST') return true;
      throw new ForbiddenException('规划凭据只允许为已发布方案提出会话建议');
    }
    if (runtime && value === `Bearer ${runtime}`) {
      if (runtime === reader || runtime === expected)
        throw new UnauthorizedException('Runtime credentials must be distinct');
      if (
        (request.method === 'GET' &&
          (scope === 'designs' ||
            scope === 'catalog' ||
            (scope === 'roles' && request.query.view === 'published'))) ||
        (request.method === 'POST' && scope === 'resolve')
      )
        return true;
      throw new ForbiddenException('运行时令牌不能配置或发布内容');
    }
    if (reader && value === `Bearer ${reader}`) {
      if (reader === expected)
        throw new UnauthorizedException('Hub reader and admin tokens must differ');
      if (
        request.method === 'GET' &&
        (scope === 'designs' || (scope === 'roles' && request.query.view === 'published'))
      )
        return true;
      throw new ForbiddenException('只读令牌只能读取已发布的设计与角色');
    }
    if (value !== `Bearer ${expected}`) throw new UnauthorizedException('Invalid Hub token');
    return true;
  }
}
