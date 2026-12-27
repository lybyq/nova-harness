/** Real compiled workbench, local HTTP server and isolated enterprise service responses. */
import 'reflect-metadata';
import { z } from 'zod';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { expect, it, vi } from 'vitest';
import { ManagedWorkbench } from './managed-workbench.js';

const root = process.env.NOVA_TEST_WORKBENCH_ROOT;
it.skipIf(!root)(
  'restricts connectors and creates a pinned plan from a personal meeting without forwarding credentials',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nova-links-'));
    const file = join(dir, 'directory.json');
    const token = randomUUID();
    const env = {
      NOVA_HUB_AUTH_ENABLED: 'true',
      NOVA_HUB_DEV_TOKEN: randomUUID(),
      NOVA_WORKBENCH_ROOT: root,
      NOVA_WORKBENCH_DIRECTORY: file,
      NOVA_WORKBENCH_DB: join(dir, 'tasks.sqlite'),
      NOVA_WB_PROXY: randomUUID(),
      NOVA_WB_EVIDENCE: randomUUID(),
      NOVA_WB_JIRA: randomUUID(),
      NOVA_WB_GIT: randomUUID(),
      NOVA_WB_WIKI: randomUUID(),
      NOVA_WB_AI: randomUUID(),
      NOVA_WB_LANXIN: randomUUID(),
      NOVA_WB_NOTIFY: randomUUID(),
      NOVA_WORKBENCH_MINUTES_DB: join(dir, 'minutes.sqlite'),
      NOVA_WORKBENCH_MINUTES_KEY: randomBytes(32).toString('hex'),
      NOVA_WORKBENCH_MINUTES_RETENTION_DAYS: '3',
    };
    const grant = {
      id: 'orders',
      develop: true,
      review: false,
      approve: false,
      dispatch: true,
      createJira: false,
      jiraTokenEnv: 'NOVA_WB_JIRA',
      gitlabTokenEnv: 'NOVA_WB_GIT',
      wikiTokenEnv: 'NOVA_WB_WIKI',
      notifyTokenEnv: 'NOVA_WB_NOTIFY',
    };
    const directory = {
      members: [
        {
          gitlab: { user: 'lin' },
          jira: { user: 'lin.jira' },
          tokenSha256: createHash('sha256').update(token).digest('hex'),
          projects: [grant],
          lanxin: {
            base: 'https://lanxin.example',
            tokenEnv: 'NOVA_WB_LANXIN',
            listPath: 'v2/meetings',
          },
          loggedAI: { base: 'https://ai.example', tokenEnv: 'NOVA_WB_AI' },
        },
      ],
      projects: [
        {
          id: 'orders',
          name: 'Orders',
          center: 'https://center.example/nova-center',
          proxyTokenEnv: 'NOVA_WB_PROXY',
          git: {
            gitlabApi: 'https://git.example/api/v4',
            gitlabProject: 105,
            tokenEnv: 'NOVA_WB_EVIDENCE',
            requiredJobs: ['unit'],
            branch: 'main',
          },
          jira: { base: 'https://jira.example', project: 'ORD', issueType: 'Task' },
          wiki: { base: 'https://wiki.example', spaces: ['ORD'] },
          notify: { base: 'https://notify.example', room: 'orders' },
        },
      ],
    };
    const store = () => writeFile(file, JSON.stringify(directory));
    const handler = new ManagedWorkbench();
    const app = express();
    const http = app.listen(0, '127.0.0.1');
    const request = globalThis.fetch;
    const keys: Record<string, string> = {
      git: env.NOVA_WB_GIT,
      jira: env.NOVA_WB_JIRA,
      lanxin: env.NOVA_WB_LANXIN,
      ai: env.NOVA_WB_AI,
      wiki: env.NOVA_WB_WIKI,
      notify: env.NOVA_WB_NOTIFY,
    };
    try {
      await store();
      const mounted = await handler.mount(env);
      for (const role of ['NOVA_HUB_READER_TOKEN', 'NOVA_DESIGN_MODEL_TOKEN']) {
        await expect(
          new ManagedWorkbench().mount({ ...env, [role]: env.NOVA_WB_JIRA }),
        ).rejects.toThrow('directory');
      }
      if (!mounted) throw new Error('Not mounted');
      app.use(mounted);
      const address = http.address();
      if (!address || typeof address === 'string') throw new Error('No TCP listener');
      const url = 'http://127.0.0.1:' + address.port + '/api/nova-dev-workbench';
      const call = (body?: object) =>
        request(url, {
          headers: {
            'content-type': 'application/json',
            'x-nova-workbench-version': '2',
            'x-nova-personal': '1',
            'x-nova-managed': '1',
            authorization: 'Bearer ' + token,
          },
          ...(body ? { method: 'POST', body: JSON.stringify({ actor: 'lin', ...body }) } : {}),
        });
      const remote = (input: object) => call({ op: 'remote', input });
      const plan = (input: object) =>
        call({ op: 'managed', project: 'orders', binding: 105, input });
      expect(
        (
          await call({
            op: 'managed',
            project: 'orders',
            binding: 106,
            input: { kind: 'list', offset: 0 },
          })
        ).status,
      ).toBe(409);
      const dashboard = await (await call()).json();
      expect(dashboard).toMatchObject({
        managed: true,
        access: { user: 'lin', jiraUser: 'lin.jira' },
      });
      for (const value of Object.values(keys))
        expect(JSON.stringify(dashboard)).not.toContain(value);
      const selected = { id: 'frontend', version: '1.2.0', checksum: 'v1' };
      const planIds: string[] = [];
      let space = 'ORD',
        login = 'lin.jira',
        project = 105,
        created = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (target: URL | string, opts: RequestInit) => {
          const address = new URL(target);
          const headers = new Headers(opts.headers);
          expect(opts.redirect).toBe('error');
          if (address.host === 'center.example') {
            expect(headers.get('origin')).toBe(address.origin);
            expect(headers.get('x-nova-user')).toBe('lin');
            expect(headers.get('x-nova-proxy-token')).toBe(env.NOVA_WB_PROXY);
            if (address.searchParams.get('view') === 'tasks') return Response.json([]);
            if (typeof opts.body !== 'string') throw new Error('Expected a JSON request');
            const body = z
              .discriminatedUnion('op', [
                z.object({ op: z.literal('recommend') }),
                z.object({ op: z.literal('list') }),
                z.object({
                  op: z.literal('create'),
                  id: z.uuid(),
                  issue: z.string(),
                  task: z.string(),
                  project: z.number(),
                  designId: z.string(),
                  designVersion: z.string(),
                  checksum: z.string(),
                }),
              ])
              .parse(JSON.parse(opts.body));
            if (body.op === 'recommend')
              return Response.json({
                project,
                revision: '1',
                choices: [{ ...selected, name: 'Frontend', reasons: ['order'], excluded: [] }],
              });
            if (body.op === 'list') return Response.json({ project, items: [] });
            expect(body).toMatchObject({
              op: 'create',
              project: 105,
              designId: selected.id,
              designVersion: selected.version,
              checksum: selected.checksum,
            });
            planIds.push(body.id);
            return Response.json({
              project,
              id: body.id,
              url: address.origin + '/nova-center?work=' + body.id,
              issue: body.issue,
              task: body.task,
              creator: 'lin',
              plan: { ...selected, name: 'Frontend' },
              status: 'open',
              updated: new Date().toISOString(),
              log: ['private'],
            });
          }
          expect(headers.get('authorization')).toBe(
            'Bearer ' + keys[address.hostname.split('.')[0]!],
          );
          switch (address.pathname) {
            case '/api/v4/user':
              return Response.json({ username: 'lin' });
            case '/api/v4/projects/105/merge_requests':
              return Response.json([
                { iid: 12, state: 'opened', title: 'orders', web_url: 'https://git.example/mr/12' },
              ]);
            case '/rest/api/2/myself':
              return Response.json({ name: login });
            case '/rest/api/2/search':
              return Response.json({
                issues: [
                  { key: 'ORD-5', fields: { summary: 'orders fix', status: { name: 'Open' } } },
                ],
              });
            case '/rest/api/2/issue':
              created++;
              return Response.json({ key: 'ORD-6' });
            case '/v2/meetings':
              return Response.json({ meetings: [] });
            case '/chat/completions':
              return Response.json({
                choices: [
                  {
                    finish_reason: 'stop',
                    message: {
                      role: 'assistant',
                      content: JSON.stringify({
                        notes: [{ line: 1, text: 'order fix' }],
                        tasks: [],
                      }),
                    },
                  },
                ],
              });
            case '/sessions/meeting-minutes':
              return Response.json({
                sessionId: 's1',
                result: { notes: [], tasks: [{ line: 1, text: 'order fix' }] },
              });
            case '/rest/api/content/123':
              return Response.json({
                id: '123',
                type: 'page',
                status: 'current',
                title: 'Orders',
                version: { number: 4 },
                space: { key: space },
              });
            case '/messages':
              return Response.json({ messageId: 'm1' });
            default:
              throw new Error('Unexpected route');
          }
        }),
      );
      expect(await (await remote({ kind: 'meetings' })).json()).toEqual({ meetings: [] });
      expect(await (await remote({ kind: 'summarize', text: 'order fix' })).json()).toMatchObject({
        tasks: [{ line: 1, text: 'order fix' }],
      });
      Object.assign(directory.members[0]!.loggedAI, { model: 'intranet-model' });
      await store();
      const recorded = await (await remote({ kind: 'summarize', text: 'order fix' })).json();
      expect(recorded).toMatchObject({ notes: [{ line: 1, text: 'order fix' }] });
      expect(z.object({ auditId: z.uuid() }).safeParse(recorded).success).toBe(true);
      await expect(
        new ManagedWorkbench().mount({ ...env, NOVA_WORKBENCH_MINUTES_DB: env.NOVA_WORKBENCH_DB }),
      ).rejects.toThrow('directory');
      expect(await (await remote({ kind: 'inbox', project: 'orders' })).json()).toMatchObject([
        { source: 'jira', rows: [{ key: 'ORD-5' }] },
        { source: 'gitlab', rows: [{ key: '!12' }] },
        { source: 'agent', unavailable: false },
      ]);
      login = 'someone.else';
      expect(await (await remote({ kind: 'inbox', project: 'orders' })).json()).toMatchObject([
        { source: 'jira', unavailable: true, rows: [] },
        { source: 'gitlab', unavailable: false },
        { source: 'agent', unavailable: false },
      ]);
      login = 'lin.jira';
      expect(
        (
          await call({
            op: 'confirmMeeting',
            source: 'meeting',
            meeting: 'meeting',
            items: [{ title: 'order fix' }],
          })
        ).status,
      ).toBe(200);
      const result = z
        .object({ personal: z.tuple([z.object({ id: z.string() })]) })
        .parse(await (await call()).json());
      const task = result.personal[0].id;
      const issue = {
        kind: 'ticket',
        project: 'orders',
        destination: 'ORD',
        task,
        assignee: 'lin.jira',
        confirmed: true,
      };
      expect((await remote(issue)).status).toBe(403);
      grant.createJira = true;
      await store();
      for (let i = 0; i < 2; i++)
        expect(await (await remote(issue)).json()).toMatchObject({
          state: 'sent',
          reference: 'ORD-6',
        });
      expect(created).toBe(1);
      expect(
        await (
          await remote({
            kind: 'notify',
            project: 'orders',
            destination: 'orders',
            task,
            assignee: 'lin',
            confirmed: true,
          })
        ).json(),
      ).toMatchObject({ state: 'sent', reference: 'm1' });
      expect(
        await (
          await plan({
            kind: 'reference',
            page: 'https://wiki.example/pages/viewpage.action?pageId=123',
          })
        ).json(),
      ).toMatchObject({ id: '123', version: 4 });
      space = 'OTHER';
      expect((await plan({ kind: 'reference', page: '123' })).status).toBe(403);
      expect(
        (await plan({ kind: 'reference', page: 'https://outside.example/pages/123' })).status,
      ).toBe(403);
      expect(await (await plan({ kind: 'recommend', task: 'order fix' })).json()).toMatchObject({
        choices: [selected],
      });
      const create = {
        kind: 'create',
        task: 'order fix',
        selected,
        issue: 'ORD-6',
        source: task,
        confirmed: true,
      };
      expect(
        (await plan({ ...create, source: 'c'.repeat(64), request: randomUUID() })).status,
      ).toBe(403);
      for (let i = 0; i < 2; i++) {
        const result = await (await plan({ ...create, request: randomUUID() })).json();
        expect(result).toMatchObject({ name: 'Frontend', project: 105 });
        expect(result).not.toHaveProperty('log');
      }
      expect(planIds).toHaveLength(2);
      expect(new Set(planIds).size).toBe(1);
      expect((await plan({ kind: 'list', offset: 0 })).status).toBe(200);
      project = 106;
      expect((await plan({ kind: 'recommend', task: 'order fix' })).status).toBe(403);
      grant.dispatch = false;
      await store();
      expect((await plan({ ...create, request: randomUUID() })).status).toBe(403);
      grant.gitlabTokenEnv = 'NOVA_WB_EVIDENCE';
      await store();
      expect((await call()).status).toBe(503);
    } finally {
      vi.unstubAllGlobals();
      await new Promise<void>((resolve) => http.close(() => resolve()));
      handler.onApplicationShutdown();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
