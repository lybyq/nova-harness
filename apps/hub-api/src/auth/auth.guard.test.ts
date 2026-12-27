import 'reflect-metadata';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthGuard } from './auth.guard.js';
import { DesignsController } from '../designs/designs.controller.js';
import { RolesController } from '../roles/roles.controller.js';
import { ResolveController } from '../resolve/resolve.controller.js';
import { CatalogController } from '../catalog/catalog.controller.js';
import { DesignAssistant, SessionPlanner } from '../assistant/assistant.module.js';

const guard = new AuthGuard(new Reflector());
function scope(
  method: string,
  action: keyof DesignsController | 'roles',
  token = 'reader',
  view = '',
) {
  const cls = action === 'roles' ? RolesController : DesignsController;
  const handler = Object.getOwnPropertyDescriptor(
    cls.prototype,
    action === 'roles' ? 'list' : action,
  )?.value as () => void;
  const ctx = new ExecutionContextHost(
    [{ method, headers: { authorization: 'Bearer ' + token }, query: { view } }],
    cls,
    handler,
  );
  return guard.canActivate(ctx);
}

describe('Hub 发布目录只读凭据', () => {
  beforeEach(() => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'true');
    vi.stubEnv('NOVA_HUB_DEV_TOKEN', 'admin');
    vi.stubEnv('NOVA_HUB_READER_TOKEN', 'reader');
  });
  afterEach(() => vi.unstubAllEnvs());
  it('规划网关只能为发布版请求建议，读令牌和运行时令牌均不能调用模型', () => {
    vi.stubEnv('NOVA_HUB_RUNTIME_TOKEN', 'runtime');
    vi.stubEnv('NOVA_HUB_PLANNER_TOKEN', 'planner');
    const access = (
      token: string,
      controller: typeof SessionPlanner | typeof DesignAssistant = SessionPlanner,
    ) =>
      guard.canActivate(
        new ExecutionContextHost(
          [{ method: 'POST', headers: { authorization: 'Bearer ' + token } }],
          controller,
          Object.getOwnPropertyDescriptor(controller.prototype, 'plan')!.value as () => void,
        ),
      );
    expect(access('planner')).toBe(true);
    expect(access('admin')).toBe(true);
    expect(access('admin', DesignAssistant)).toBe(true);
    for (const token of ['runtime', 'reader']) {
      expect(() => access(token)).toThrow(ForbiddenException);
      expect(() => access(token, DesignAssistant)).toThrow(ForbiddenException);
    }
    expect(() => access('planner', DesignAssistant)).toThrow(ForbiddenException);
    expect(() => scope('POST', 'publish', 'planner')).toThrow(ForbiddenException);
    expect(() => scope('GET', 'catalog', 'planner')).toThrow(ForbiddenException);
    vi.stubEnv('NOVA_HUB_PLANNER_TOKEN', 'runtime');
    expect(() => access('runtime')).toThrow(UnauthorizedException);
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'false');
    expect(() => access('admin')).toThrow(UnauthorizedException);
  });
  it('运行时令牌可读取能力并解析角色，禁止访问管理与发布', () => {
    vi.stubEnv('NOVA_HUB_RUNTIME_TOKEN', 'runtime');
    expect(scope('GET', 'catalog', 'runtime')).toBe(true);
    expect(scope('GET', 'roles', 'runtime', 'published')).toBe(true);
    expect(() => scope('GET', 'list', 'runtime')).toThrow(ForbiddenException);
    expect(() => scope('POST', 'publish', 'runtime')).toThrow(ForbiddenException);
    const headers = { authorization: 'Bearer runtime' };
    expect(
      guard.canActivate(
        new ExecutionContextHost(
          [{ method: 'POST', headers }],
          ResolveController,
          Object.getOwnPropertyDescriptor(ResolveController.prototype, 'resolve')!
            .value as () => void,
        ),
      ),
    ).toBe(true);
    expect(
      guard.canActivate(
        new ExecutionContextHost(
          [{ method: 'GET', headers }],
          CatalogController,
          Object.getOwnPropertyDescriptor(CatalogController.prototype, 'get')!.value as () => void,
        ),
      ),
    ).toBe(true);
    vi.stubEnv('NOVA_HUB_RUNTIME_TOKEN', 'reader');
    expect(() => scope('GET', 'catalog', 'reader')).toThrow(UnauthorizedException);
  });
  it('只读令牌不能发布、查看草稿或取回历史版本', () => {
    expect(scope('GET', 'catalog')).toBe(true);
    expect(scope('GET', 'roles', 'reader', 'published')).toBe(true);
    expect(() => scope('GET', 'roles')).toThrow(ForbiddenException);
    expect(() => scope('POST', 'publish')).toThrow(ForbiddenException);
    expect(() => scope('GET', 'history')).toThrow(ForbiddenException);
    expect(() => scope('GET', 'list')).toThrow(ForbiddenException);
    expect(() => scope('POST', 'catalog')).toThrow(ForbiddenException);
  });
  it('区分管理员、无效及重复凭据', () => {
    expect(scope('POST', 'publish', 'admin')).toBe(true);
    expect(() => scope('GET', 'catalog', 'other')).toThrow(UnauthorizedException);
    vi.stubEnv('NOVA_HUB_READER_TOKEN', 'admin');
    expect(() => scope('GET', 'catalog', 'admin')).toThrow(UnauthorizedException);
  });
});
