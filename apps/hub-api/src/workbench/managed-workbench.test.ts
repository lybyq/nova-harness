import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ManagedWorkbench } from './managed-workbench.js';

const base = { NOVA_HUB_AUTH_ENABLED: 'true', NOVA_HUB_DEV_TOKEN: randomUUID() };
const root = process.env.NOVA_TEST_WORKBENCH_ROOT;
const database = process.env.NOVA_DESIGN_TEST_DATABASE_URL;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

describe('optional managed desktop endpoint', () => {
  it.skipIf(!root || !database)(
    'keeps personal and administrator routes separate on the real Nest application',
    async () => {
      vi.stubEnv('DATABASE_URL', database);
      // Never schedule external catalog sync from an isolated test application.
      vi.stubEnv('NOVA_SYNC_DISABLED', 'yes');
      vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'true');
      vi.stubEnv('NOVA_HUB_DEV_TOKEN', base.NOVA_HUB_DEV_TOKEN);
      const { AppModule } = await import('../app.module.js');
      const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
      const path = await mkdtemp(join(tmpdir(), 'nova-hub-integration-'));
      try {
        const file = join(path, 'directory.json');
        const token = randomUUID();
        await writeFile(
          file,
          JSON.stringify({
            members: [
              {
                gitlab: { user: 'alice' },
                jira: { user: 'a1' },
                tokenSha256: digest(token),
                projects: [],
              },
            ],
            projects: [],
          }),
        );
        const router = await app
          .get(ManagedWorkbench)
          .mount({
            ...base,
            NOVA_WORKBENCH_ROOT: root,
            NOVA_WORKBENCH_DIRECTORY: file,
            NOVA_WORKBENCH_DB: join(path, 'queue.sqlite'),
          });
        if (!router) throw new Error('Expected managed workbench');
        app.use(router);
        app.setGlobalPrefix('api/v1');
        await app.listen(0, '127.0.0.1');
        const url = await app.getUrl();
        const headers = { authorization: 'Bearer ' + token, 'x-nova-workbench-version': '2' };
        expect(
          await (await fetch(url + '/api/nova-dev-workbench', { headers })).json(),
        ).toMatchObject({ access: { user: 'alice' } });
        expect((await fetch(url + '/api/v1/designs', { headers })).status).toBe(401);
      } finally {
        await app.close();
        await rm(path, { recursive: true, force: true });
      }
    },
  );
  it('stays unmounted unless explicitly configured and refuses partial configuration', async () => {
    const server = new ManagedWorkbench();
    expect(await server.mount({})).toBeUndefined();
    await expect(server.mount({ ...base, NOVA_WORKBENCH_ROOT: 'relative' })).rejects.toThrow(
      'absolute paths',
    );
  });

  it.skipIf(!root)(
    'checks personal and device credentials, filters proxy headers and applies revocations on the next request',
    async () => {
      const folder = await mkdtemp(join(tmpdir(), 'nova-workbench-'));
      const path = join(folder, 'roster.json');
      const token = randomUUID(),
        device = randomUUID(),
        proxy = randomUUID(),
        id = randomUUID();
      const directory = {
        members: [
          {
            gitlab: { user: 'alice' },
            jira: { user: 'a1' },
            tokenSha256: digest(token),
            devices: [{ id: 'pc', tokenSha256: digest(device) }],
            projects: [{ id: 'orders', develop: true, approve: false, review: false }],
          },
        ],
        projects: [
          {
            id: 'orders',
            name: 'Orders',
            center: 'https://orders.example.internal/nova-center',
            proxyTokenEnv: 'NOVA_WB_PROXY',
            git: {
              gitlabProject: 105,
              gitlabApi: 'https://git.example.internal/api/v4',
              tokenEnv: 'NOVA_WB_GIT',
              branch: 'main',
              requiredJobs: ['unit'],
            },
          },
        ],
      };
      const settings = {
        ...base,
        NOVA_WORKBENCH_ROOT: root,
        NOVA_WORKBENCH_DIRECTORY: path,
        NOVA_WORKBENCH_DB: join(folder, 'test.sqlite'),
        NOVA_WB_GIT: randomUUID(),
        NOVA_WB_PROXY: proxy,
      };
      const workbench = new ManagedWorkbench();
      const app = express();
      const http = app.listen(0, '127.0.0.1');
      const request = globalThis.fetch;
      try {
        await writeFile(path, JSON.stringify(directory));
        const router = await workbench.mount(settings);
        if (!router) throw new Error('Expected workbench router');
        app.use(router);
        const address = http.address();
        if (!address || typeof address === 'string') throw new Error('Expected TCP port');
        const url = 'http://127.0.0.1:' + address.port + '/api/nova-dev-workbench';
        const call = (body?: object | string, overrides: Record<string, string> = {}) =>
          request(url, {
            headers: {
              'content-type': 'application/json',
              authorization: 'Bearer ' + token,
              'x-nova-workbench-version': '2',
              'x-nova-personal': '1',
              'x-nova-user': 'someone',
              ...overrides,
            },
            ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
          });
        const dashboard = await call();
        expect(dashboard.headers.get('x-nova-workbench-version')).toBe('2');
        expect(await dashboard.json()).toMatchObject({
          access: {
            user: 'alice',
            configure: false,
            projects: [{ id: 'orders', gitlabProject: 105 }],
          },
          personal: [],
        });
        expect(
          (await call(undefined, { authorization: 'Bearer ' + base.NOVA_HUB_DEV_TOKEN })).status,
        ).toBe(401);
        expect((await call(undefined, { 'x-nova-workbench-version': '1' })).status).toBe(426);
        expect((await call('a'.repeat(131072))).status).toBe(413);
        const order = {
          id,
          assignee: 'alice',
          initiator: 'lead',
          task: 'test',
          role: 'dev',
          roleVersion: '1.0.0',
          capabilities: ['entry'],
          versions: { entry: '1' },
          delivery: {
            run: id,
            project: 105,
            phase: 'implement',
            issue: '12',
            title: 'Delivery',
            team: 'ops',
            scenario: 'test',
            branch: 'main',
            base: 'a'.repeat(40),
          },
          plan: {
            id: randomUUID(),
            node: 'impl',
            checksum: 'a'.repeat(64),
            entrySkill: 'entry',
            requiredJobs: ['unit'],
            maxTurns: 5,
            timeoutMinutes: 15,
            steps: [{ id: 'edit', instruction: 'inspect', tools: [] }],
          },
          generation: 0,
          status: 'waiting',
          updated: new Date().toISOString(),
        };
        const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => {
          if (typeof options?.body !== 'string') throw new Error('Expected JSON request');
          const command = queueOperation(options.body);
          return Response.json(
            command === 'list'
              ? { items: [order], total: 1 }
              : command === 'get'
                ? order
                : { ...order, status: 'claimed', generation: 1, device: 'pc' },
          );
        });
        const list = { op: 'desktopList', actor: 'alice', project: 'orders', offset: 0 };
        expect((await call({ ...list, actor: 'someone' })).status).toBe(403);
        expect(upstream).not.toHaveBeenCalled();
        expect(await (await call(list)).json()).toMatchObject({ items: [{ id }], total: 1 });
        const [target, options] = upstream.mock.calls[0]!;
        expect(target instanceof URL && target.href).toBe(
          directory.projects[0]!.center + '?view=desktop',
        );
        const forwarded = new Headers(options?.headers);
        expect(forwarded.get('x-nova-user')).toBe('alice');
        expect(forwarded.get('x-nova-proxy-token')).toBe(proxy);
        expect(forwarded.has('authorization')).toBe(false);
        const claim = {
          actor: 'alice',
          project: 'orders',
          input: { op: 'claim', id, device: 'pc', claim: randomUUID(), generation: 0 },
        };
        expect((await call(claim, { 'x-nova-device-token': 'bad' })).status).toBe(403);
        expect(upstream).toHaveBeenCalledTimes(2);
        expect(await (await call(claim, { 'x-nova-device-token': device })).json()).toMatchObject({
          id,
          status: 'claimed',
        });
        expect(upstream).toHaveBeenCalledTimes(4);
        await writeFile(path, JSON.stringify({ ...directory, members: [] }));
        expect((await call(list)).status).toBe(401);
        await writeFile(
          path,
          JSON.stringify({ ...directory, members: [...directory.members, ...directory.members] }),
        );
        expect((await call(list)).status).toBe(503);
        expect(upstream).toHaveBeenCalledTimes(4);
      } finally {
        await new Promise<void>((resolve) => http.close(() => resolve()));
        workbench.onApplicationShutdown();
        await rm(folder, { recursive: true, force: true });
      }
    },
  );
});

function queueOperation(body: string): string {
  const parsed: { op: string } = JSON.parse(body) as { op: string };
  return parsed.op;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
