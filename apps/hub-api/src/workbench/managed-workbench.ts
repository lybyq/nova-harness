import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Router, raw, type ErrorRequestHandler } from 'express';
import { z } from 'zod';

const name = z.string().trim().min(1).max(160);
const id = z.string().regex(/^[a-zA-Z0-9][\w.@-]{0,119}$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const key = z.string().regex(/^NOVA_WB_[A-Z0-9_]+$/);
const endpoint = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !(url.username || url.password || url.search || url.hash);
});
const connection = z.strictObject({ base: endpoint, tokenEnv: key });
const relativeRoute = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;
const lanxin = connection
  .extend({
    mode: z.enum(['gateway', 'mcp']).default('gateway'),
    listPath: z.string().regex(relativeRoute).optional(),
    transcriptPath: z
      .string()
      .refine(
        (v) => v.split('{id}').length === 2 && relativeRoute.test(v.replace('{id}', 'meeting')),
      )
      .optional(),
  })
  .refine((v) => v.mode !== 'mcp' || (!v.listPath && !v.transcriptPath));
const member = z.strictObject({
  gitlab: z.strictObject({ user: z.string().regex(/^[A-Za-z0-9_.-]{1,160}$/) }),
  jira: z.strictObject({ user: name }),
  tokenSha256: hash,
  lanxin: lanxin.optional(),
  loggedAI: connection.extend({ model: name.optional() }).optional(),
  devices: z.array(z.strictObject({ id: name, tokenSha256: hash })).default([]),
  projects: z.array(
    z.strictObject({
      id,
      develop: z.boolean(),
      review: z.boolean(),
      approve: z.boolean(),
      dispatch: z.boolean().default(false),
      gitlabTokenEnv: key.optional(),
      jiraTokenEnv: key.optional(),
      createJira: z.boolean().default(false),
      wikiTokenEnv: key.optional(),
      notifyTokenEnv: key.optional(),
    }),
  ),
});
const project = z.strictObject({
  id,
  name,
  center: endpoint.refine((value) => new URL(value).pathname === '/nova-center'),
  proxyTokenEnv: key,
  jira: z
    .strictObject({
      base: endpoint,
      project: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
      issueType: name,
    })
    .optional(),
  notify: z
    .strictObject({
      base: endpoint,
      room: name,
      mode: z.enum(['gateway', 'lanxin']).default('gateway'),
    })
    .refine((v) => v.mode !== 'lanxin' || /^[^\s\p{Cc}]+$/u.test(v.room))
    .optional(),
  wiki: z.strictObject({ base: endpoint, spaces: z.array(name).min(1) }).optional(),
  git: z.strictObject({
    gitlabApi: endpoint,
    gitlabProject: z.number().int().positive(),
    branch: name,
    profile: name.optional(),
    requiredJobs: z.array(name).min(1),
    tokenEnv: key,
  }),
});
const settings = z.strictObject({ members: z.array(member), projects: z.array(project) });
type Secret = { base: string; token: string };
type Recorded = Secret & {
  model: string;
  actor: string;
  file: string;
  key: string;
  retentionDays: number;
};
type Actor = { user: string; jiraUser?: string };
type MeetingReader = {
  createMeetingReader(input: Secret & { mapFile?: string }): object;
  createGroupNotifier(
    input: Secret & { room: string },
  ): (message: object, signal: AbortSignal) => Promise<unknown>;
};

async function meetingReader(env: NodeJS.ProcessEnv): Promise<MeetingReader> {
  const base = env.NOVA_WORKBENCH_LANXIN_ROOT;
  const file = env.NOVA_WORKBENCH_LANXIN_MAP_FILE;
  if (!base || !isAbsolute(base) || (file !== undefined && !isAbsolute(file)))
    throw new Error(
      'Lanxin adapters require an absolute package root and optional absolute map path',
    );
  const module = (await import(
    pathToFileURL(join(base, 'dist', 'meeting-bridge.js')).href
  )) as MeetingReader;
  if (typeof module.createMeetingReader !== 'function')
    throw new Error('Incompatible Lanxin meeting adapter');
  return module;
}

function unique(values: string[]) {
  if (new Set(values).size !== values.length) throw new Error('Duplicate workbench mapping');
}

/** Resolve each request against one version of the administrator-owned directory. */
async function snapshot(path: string, env: NodeJS.ProcessEnv) {
  const parsed = settings.safeParse(JSON.parse(await readFile(path, 'utf8')));
  if (!parsed.success) throw new Error('Invalid workbench directory');
  const { members, projects } = parsed.data;
  function recording() {
    const file = env.NOVA_WORKBENCH_MINUTES_DB;
    const key = env.NOVA_WORKBENCH_MINUTES_KEY;
    const retentionDays = Number(env.NOVA_WORKBENCH_MINUTES_RETENTION_DAYS);
    if (
      !file ||
      !isAbsolute(file) ||
      !relative(file, env.NOVA_WORKBENCH_DB!) ||
      !relative(file, path) ||
      !key ||
      !/^[0-9a-f]{64}$/.test(key) ||
      !Number.isInteger(retentionDays) ||
      retentionDays < 1 ||
      retentionDays > 365
    )
      throw new Error('Set a separate absolute minutes database path, key and retention period');
    return { file, key, retentionDays };
  }
  unique(members.map((m) => m.gitlab.user.toLowerCase()));
  unique(members.map((m) => m.jira.user.toLowerCase()));
  unique(members.flatMap((m) => m.devices.map((d) => d.id)));
  unique(members.flatMap((m) => [m.tokenSha256, ...m.devices.map((d) => d.tokenSha256)]));
  unique(projects.map((p) => p.id));
  unique(projects.map((p) => String(p.git.gitlabProject)));
  for (const m of members) {
    unique(m.projects.map((g) => g.id));
    if (m.projects.some((g) => !projects.some((p) => p.id === g.id)))
      throw new Error('Unknown workbench project');
  }
  const resolved = projects.map(({ proxyTokenEnv, git: { tokenEnv, ...git }, ...p }) => {
    const proxyToken = env[proxyTokenEnv];
    const token = env[tokenEnv];
    if (!token || !proxyToken || !/^[!-~]{32,}$/.test(proxyToken) || token === proxyToken)
      throw new Error('Invalid workbench credentials');
    return {
      ...p,
      workbench: true,
      desktop: true,
      proxyToken,
      git: { ...git, token, strictEvidence: true, junit: true },
    };
  });
  unique(resolved.map((p) => p.proxyToken));
  // Personal services must never receive a device key, project proxy, or evidence credential.
  const forbidden = new Set([
    env.NOVA_WORKBENCH_MINUTES_KEY,
    env.NOVA_HUB_DEV_TOKEN,
    env.NOVA_HUB_PLANNER_TOKEN,
    env.NOVA_HUB_READER_TOKEN,
    env.NOVA_DESIGN_MODEL_TOKEN,
    env.NOVA_HUB_RUNTIME_TOKEN,
    ...resolved.flatMap((p) => [p.proxyToken, p.git.token]),
  ]);
  const hashes = new Set(
    members.flatMap((m) => [m.tokenSha256, ...m.devices.map((d) => d.tokenSha256)]),
  );
  const bindings = new Map<string, string>();
  function credential(secret: string, user: string, base: string, kind: string) {
    const token = env[secret];
    if (
      !token ||
      !/^[!-~]+$/.test(token) ||
      forbidden.has(token) ||
      hashes.has(createHash('sha256').update(token).digest('hex'))
    )
      throw new Error('Invalid personal connector credentials');
    const binding = JSON.stringify([user, base, kind]);
    if (bindings.has(token) && bindings.get(token) !== binding)
      throw new Error('Personal connector token reused');
    bindings.set(token, binding);
    return { base, token };
  }
  const directNotify = projects.some((p) => p.notify?.mode === 'lanxin');
  const bridge =
    directNotify || members.some((m) => m.lanxin?.mode === 'mcp')
      ? await meetingReader(env)
      : undefined;
  if (directNotify && typeof bridge?.createGroupNotifier !== 'function')
    throw new Error('Incompatible Lanxin notification adapter');
  const sources = new Map<
    string,
    { jiraUser: string; projects: Map<string, object>; meetings: object; ai?: Secret | Recorded }
  >();
  const accounts = members.map(({ lanxin, loggedAI, projects: grants, ...account }) => {
    const user = account.gitlab.user;
    const connections = new Map<string, object>();
    const meetingAuth = lanxin && credential(lanxin.tokenEnv, user, lanxin.base, 'lanxin');
    const meetings =
      lanxin && meetingAuth
        ? lanxin.mode === 'mcp'
          ? {
              reader: bridge!.createMeetingReader({
                ...meetingAuth,
                ...(env.NOVA_WORKBENCH_LANXIN_MAP_FILE
                  ? { mapFile: env.NOVA_WORKBENCH_LANXIN_MAP_FILE }
                  : {}),
              }),
            }
          : {
              lanxin: {
                ...meetingAuth,
                listPath: lanxin.listPath,
                transcriptPath: lanxin.transcriptPath,
              },
            }
        : {};
    sources.set(user, {
      jiraUser: account.jira.user,
      projects: connections,
      meetings,
      ...(loggedAI
        ? {
            ai: {
              ...credential(loggedAI.tokenEnv, user, loggedAI.base, 'loggedAI'),
              ...(loggedAI.model ? { actor: user, model: loggedAI.model, ...recording() } : {}),
            },
          }
        : {}),
    });
    const visible = grants.map(
      ({ gitlabTokenEnv, jiraTokenEnv, createJira, notifyTokenEnv, wikiTokenEnv, ...grant }) => {
        const p = resolved.find((p) => p.id === grant.id)!;
        if (
          (jiraTokenEnv && !p.jira) ||
          (createJira && (!grant.develop || !jiraTokenEnv)) ||
          (notifyTokenEnv && (!grant.develop || !p.notify)) ||
          (wikiTokenEnv && !p.wiki)
        )
          throw new Error('Connector requires the matching project service and grant');
        const notify =
          notifyTokenEnv && p.notify
            ? { ...credential(notifyTokenEnv, user, p.notify.base, 'notify'), room: p.notify.room }
            : undefined;
        connections.set(grant.id, {
          gitlabProject: p.git.gitlabProject,
          agent: { base: new URL(p.center).origin, token: p.proxyToken, center: true },
          ...(gitlabTokenEnv
            ? { gitlab: { ...credential(gitlabTokenEnv, user, p.git.gitlabApi, 'gitlab'), user } }
            : {}),
          ...(jiraTokenEnv && p.jira
            ? {
                jira: {
                  ...credential(jiraTokenEnv, user, p.jira.base, 'jira'),
                  project: p.jira.project,
                  issueType: p.jira.issueType,
                  user: account.jira.user,
                  readOnly: !createJira,
                  users: createJira
                    ? members
                        .filter((m) =>
                          m.projects.some(
                            (g) => g.id === grant.id && (g.develop || g.review || g.approve),
                          ),
                        )
                        .map((m) => m.jira.user)
                    : [],
                },
              }
            : {}),
          ...(wikiTokenEnv && p.wiki
            ? {
                wiki: {
                  ...credential(wikiTokenEnv, user, p.wiki.base, 'wiki'),
                  spaces: p.wiki.spaces,
                },
              }
            : {}),
          ...(notify
            ? {
                notify:
                  p.notify?.mode === 'lanxin'
                    ? { ...notify, mode: 'lanxin', sendGroup: bridge!.createGroupNotifier(notify) }
                    : notify,
              }
            : {}),
        });
        return grant;
      },
    );
    return { ...account, projects: visible };
  });
  return { members: accounts, projects: resolved, sources, directNotify };
}

type Directory = Awaited<ReturnType<typeof snapshot>>;
interface Handler {
  fetch(request: Request): Promise<Response>;
  close(): void;
}
interface Workbench {
  endpointPath: string;
  managedVersion: number;
  meetingAdapterVersion: number;
  notificationAdapterVersion?: number;
  loggedMinutes(endpoint: Secret): (text: string, signal: AbortSignal) => Promise<unknown>;
  recordedMinutes(endpoint: Recorded): (text: string, signal: AbortSignal) => Promise<unknown>;
  intranetHub(adapters: {
    members(): Promise<Directory['members']>;
    projects(): Promise<Directory['projects']>;
    catalog(): Promise<never[]>;
    capabilities(): Promise<never[]>;
    save(): Promise<never>;
  }): object;
  createWorkbench(options: {
    file: string;
    hub: object;
    connectors: {
      managed: true;
      meetings(actor: Actor): Promise<object>;
      project(actor: Actor, id: string): Promise<object>;
    };
  }): Handler;
}

const route = '/api/nova-dev-workbench';
const version = 'x-nova-workbench-version';
const responseHeaders = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  [version]: '2',
};

/** Optional desktop queue. Personal authentication is handled by the workbench module on every request. */
@Injectable()
export class ManagedWorkbench implements OnApplicationShutdown {
  private active?: Handler;

  async mount(env: NodeJS.ProcessEnv): Promise<Router | undefined> {
    const {
      NOVA_WORKBENCH_ROOT: root,
      NOVA_WORKBENCH_DIRECTORY: path,
      NOVA_WORKBENCH_DB: file,
    } = env;
    if (root === undefined && path === undefined && file === undefined) return;
    if (
      env.NOVA_HUB_AUTH_ENABLED !== 'true' ||
      !env.NOVA_HUB_DEV_TOKEN ||
      !root ||
      !file ||
      !path ||
      ![root, path, file].every((p) => isAbsolute(p))
    )
      throw new Error('Workbench requires Hub authentication and three absolute paths');
    const initial = await snapshot(path, env).catch(() => {
      throw new Error('Check workbench directory, grants and secrets');
    });
    const api = (await import(pathToFileURL(join(root, 'lib', 'hub.js')).href)) as Workbench;
    if (
      api.endpointPath !== route ||
      api.managedVersion !== 1 ||
      api.meetingAdapterVersion !== 1 ||
      (initial.directNotify && api.notificationAdapterVersion !== 1) ||
      ([...initial.sources.values()].some((owner) => owner.ai && 'model' in owner.ai) &&
        typeof api.recordedMinutes !== 'function') ||
      typeof api.loggedMinutes !== 'function'
    )
      throw new Error('Update the workbench Hub module and desktop client together');
    const snapshots = new AsyncLocalStorage<Directory>();
    function current() {
      const value = snapshots.getStore();
      if (!value) throw new Error('Missing workbench directory');
      return value;
    }
    function services(actor: Actor) {
      const owner = current().sources.get(actor.user);
      if (!owner || owner.jiraUser !== actor.jiraUser)
        throw new Error('Unknown workbench identity');
      return owner;
    }
    const service = api.createWorkbench({
      file,
      connectors: {
        managed: true,
        async meetings(actor) {
          const owner = services(actor);
          return {
            ...owner.meetings,
            ...(owner.ai
              ? {
                  summarize:
                    'model' in owner.ai
                      ? api.recordedMinutes(owner.ai)
                      : api.loggedMinutes(owner.ai),
                }
              : {}),
          };
        },
        async project(actor, id) {
          if (current().directNotify && api.notificationAdapterVersion !== 1)
            throw new Error('Update the workbench module for Lanxin group notifications');
          const config = services(actor).projects.get(id);
          if (!config) throw new Error('Unknown project grant');
          return config;
        },
      },
      hub: api.intranetHub({
        members: async () => current().members,
        projects: async () => current().projects,
        // Managed plans come from /designs/catalog. Do not expose a second editable legacy catalog.
        catalog: async () => [],
        capabilities: async () => [],
        save: async () => {
          throw new Error('Managed plans must be published in Hub');
        },
      }),
    });
    this.active = service;
    const router = Router({ caseSensitive: true, strict: true });
    router.all(
      route,
      raw({ type: 'application/json', limit: 128 * 1024, inflate: false }),
      async (req, res) => {
        res.set(responseHeaders);
        if (!['GET', 'POST'].includes(req.method) || req.originalUrl !== route) {
          res.status(400).json({ error: 'invalid' });
          return;
        }
        const headers = new Headers();
        for (const key of [
          'authorization',
          'content-type',
          version,
          'x-nova-device-token',
          'x-nova-personal',
          'x-nova-managed',
        ]) {
          const value = req.get(key);
          if (value) headers.set(key, value);
        }
        const controller = new AbortController();
        const disconnect = () => controller.abort();
        res.once('close', disconnect);
        try {
          const request = new Request('https://workbench.internal' + route, {
            method: req.method,
            headers,
            signal: controller.signal,
            ...(req.method === 'POST' && Buffer.isBuffer(req.body)
              ? { body: new Uint8Array(req.body) }
              : {}),
          });
          const result = await snapshots.run(await snapshot(path, env), () =>
            service.fetch(request),
          );
          if (result.headers.get(version) !== '2') throw new Error('Incompatible protocol');
          res
            .status(result.status)
            .type('application/json')
            .send(Buffer.from(await result.arrayBuffer()));
        } catch {
          res.status(503).json({ error: 'unavailable' });
        } finally {
          res.off('close', disconnect);
        }
      },
    );
    const failure: ErrorRequestHandler = (error: unknown, _req, res, next) => {
      if (res.headersSent) return next(error);
      const large = error instanceof Error && 'status' in error && error.status === 413;
      res
        .set(responseHeaders)
        .status(large ? 413 : 400)
        .json({ error: large ? 'too_large' : 'invalid' });
    };
    router.use(route, failure);
    return router;
  }

  onApplicationShutdown(): void {
    this.active?.close();
  }
}
