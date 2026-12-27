/** Mounted Hub, built Lanxin adapter and workbench. Only the upstream gateway is simulated. */
import 'reflect-metadata';
import { z } from 'zod';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { expect, it, vi } from 'vitest';
import { ManagedWorkbench } from './managed-workbench.js';

const wb = process.env.NOVA_TEST_WORKBENCH_ROOT;
const lx = process.env.NOVA_TEST_LANXIN_ROOT;
it.skipIf(!wb || !lx)(
  'binds direct Lanxin confirmations to the approved project and retains uncertain receipts',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nova-notify-'));
    const path = join(dir, 'directory.json');
    const token = randomUUID();
    const handler = new ManagedWorkbench();
    const app = express();
    const server = app.listen(0, '127.0.0.1');
    const request = globalThis.fetch;
    const cred = randomUUID();
    const env = {
      NOVA_HUB_AUTH_ENABLED: 'true',
      NOVA_HUB_DEV_TOKEN: randomUUID(),
      NOVA_WORKBENCH_ROOT: wb,
      NOVA_WORKBENCH_DIRECTORY: path,
      NOVA_WORKBENCH_DB: join(dir, 'work.db'),
      NOVA_WORKBENCH_LANXIN_ROOT: lx,
      NOVA_WB_PROXY: randomUUID(),
      NOVA_WB_GIT: randomUUID(),
      NOVA_WB_NOTIFY: cred,
    };
    const grant = {
      id: 'orders',
      develop: true,
      review: false,
      approve: false,
      notifyTokenEnv: 'NOVA_WB_NOTIFY',
    };
    const notify = { base: 'https://lanxin.example/api', room: 'orders', mode: 'lanxin' };
    const write = () =>
      writeFile(
        path,
        JSON.stringify({
          members: [
            {
              gitlab: { user: 'lin' },
              jira: { user: 'lin.jira' },
              tokenSha256: createHash('sha256').update(token).digest('hex'),
              projects: [grant],
            },
          ],
          projects: [
            {
              id: 'orders',
              name: 'Orders',
              center: 'https://center.example/nova-center',
              proxyTokenEnv: 'NOVA_WB_PROXY',
              notify,
              git: {
                gitlabApi: 'https://git.example/api/v4',
                gitlabProject: 15,
                tokenEnv: 'NOVA_WB_GIT',
                requiredJobs: ['unit'],
                branch: 'main',
              },
            },
          ],
        }),
      );
    try {
      await write();
      const route = await handler.mount(env);
      if (!route) throw new Error('not mounted');
      app.use(route);
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No TCP listener');
      const url = 'http://127.0.0.1:' + address.port + '/api/nova-dev-workbench';
      const post = (body?: object) =>
        request(url, {
          headers: {
            'content-type': 'application/json',
            'x-nova-workbench-version': '2',
            'x-nova-personal': '1',
            'x-nova-managed': '1',
            authorization: 'Bearer ' + token,
          },
          method: body ? 'POST' : 'GET',
          ...(body ? { body: JSON.stringify({ actor: 'lin', ...body }) } : {}),
        });
      const gateway = vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ ok: true, result: { groupId: 'orders', messageId: 'lx-1' } }),
        )
        .mockResolvedValueOnce(
          Response.json({ ok: true, result: { messageId: 'lx-2', success: false } }),
        );
      vi.stubGlobal('fetch', gateway);
      expect(
        (
          await post({
            op: 'confirmMeeting',
            meeting: 'Review',
            source: 'lx:42',
            items: [{ title: 'Verify order', due: '2026-12-30' }, { title: 'Check status' }],
          })
        ).status,
      ).toBe(200);
      const { personal: tasks } = z
        .object({ personal: z.array(z.object({ id: z.string(), title: z.string() })) })
        .parse(await (await post()).json());
      const task = tasks.find((t) => t.title === 'Verify order')!.id;
      const remote = (input: object) =>
        post({ op: 'remote', input: { project: 'orders', task, ...input } });
      const receipt = z
        .object({ notifyScope: z.string() })
        .parse(await (await remote({ kind: 'targets' })).json());
      const send = {
        kind: 'notify',
        destination: 'orders',
        assignee: 'lin',
        confirmed: true,
        notifyScope: receipt.notifyScope,
      };
      expect(receipt.notifyScope).toMatch(/^[0-9a-f]{64}$/);
      expect((await remote({ ...send, notifyScope: undefined })).status).toBe(409);
      expect((await remote({ ...send, destination: 'other' })).status).toBe(403);
      expect((await remote({ ...send, confirmed: false })).status).toBe(400);
      notify.mode = 'gateway';
      await write();
      expect((await remote(send)).status).toBe(409);
      notify.mode = 'lanxin';
      await write();
      expect(gateway).not.toHaveBeenCalled();
      for (let i = 0; i < 2; i++)
        expect(await (await remote(send)).json()).toEqual({ state: 'sent', reference: 'lx-1' });
      expect(gateway).toHaveBeenCalledTimes(1);
      const [target, init] = gateway.mock.calls[0] as [URL, RequestInit];
      expect(target.href).toBe('https://lanxin.example/api/tools/lanxin_send_group_message');
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer ' + cred);
      expect(new Headers(init.headers).get('idempotency-key')).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.parse(z.string().parse(init.body))).toEqual({
        groupId: 'orders',
        text: 'Verify order · 2026-12-30',
      });
      const other = tasks.find((t) => t.title === 'Check status')!.id;
      for (let i = 0; i < 2; i++)
        expect(await (await remote({ ...send, task: other })).json()).toMatchObject({
          state: 'unknown',
        });
      expect(gateway).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      handler.onApplicationShutdown();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
