import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  capabilitySchema,
  roleProfileSchema,
  workDesignSchema,
  type WorkDesign,
} from '@nova-cbb/harness-contracts';
import { compileDesign, type DesignSources } from '../designs/compiler.js';
import { DesignAssistant, SessionPlanner } from './assistant.module.js';

const common = {
  name: '服务交付',
  description: '范围',
  triggers: ['创建接口'],
  exclusions: [],
  version: '1.0.0',
};
const scene = {
  ...common,
  kind: 'scenario',
  id: 'backend',
  roleId: 'engineer',
  entrySkill: 'entry',
  inputs: ['需求'],
  deliverable: '验收报告',
  reviewer: '研发主管',
  rules: ['使用 NestJS'],
  practices: ['aidd', 'sdd', 'tdd'],
  maxTurns: 9,
  maxRetries: 1,
  timeoutMinutes: 20,
  steps: ['spec', 'read', 'compare', 'approve', 'edit', 'test']
    .map(
      (id) =>
        ({
          id,
          name: id,
          kind: id === 'test' || id === 'approve' ? 'check' : id === 'read' ? 'tool' : 'reason',
          instructions: id === 'spec' ? 'private-done' : '处理 ' + id,
          output: '产物 ' + id,
          capabilityIds: id === 'read' ? ['query'] : [],
          workspaceWrite: id === 'edit',
        }) as const,
    )
    .map((step) => ({ ...step, capabilityIds: [...step.capabilityIds] })),
} satisfies WorkDesign;
const team = {
  ...common,
  id: 'delivery',
  kind: 'team',
  nodes: [['first'], ['front', 'first'], ['back', 'first'], ['join', 'front', 'back']].map(
    ([id, ...dependsOn]) => ({ id: id!, dependsOn, scenarioId: scene.id, reviewer: '对应负责人' }),
  ),
} satisfies WorkDesign;

const goal = '生成交付计划';
const feedback = '先核对异常规则';
const summary = '调整分析顺序，保留验收关卡';
const extra = { id: 'add', name: '澄清', instructions: '对照定义', output: '未决项' };
const patch = {
  summary,
  steps: [
    { id: 'compare', guidance: feedback },
    { id: 'read' },
    extra,
    { id: 'approve' },
    { id: 'edit' },
    { id: 'test' },
  ],
};
const job = { document: scene, goal, feedback, completedIds: ['spec'] };
const nodes = [
  { id: 'back', dependsOn: ['first'] },
  { id: 'front', dependsOn: ['first', 'back'] },
  { id: 'join', dependsOn: ['front', 'back'] },
];
const teamJob = { document: team, goal, completedIds: ['first'] };
const respond = (content: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });

function fixture() {
  const role = roleProfileSchema.parse({
    apiVersion: 'harness.nova/v1',
    kind: 'RoleProfile',
    metadata: { id: 'engineer', displayName: '工程师', version: '1' },
    runtime: { default: 'nova' },
    capabilities: {
      required: [{ id: 'entry', configuration: { hidden: 'private-config' } }, { id: 'query' }],
    },
  });
  const sources: DesignSources = {
    roles: new Map([[role.metadata.id, role]]),
    catalog: new Map(
      ['entry', 'query'].map((id) => [
        id,
        capabilitySchema.parse({
          id,
          name: id,
          displayName: id,
          type: id === 'entry' ? 'skill' : 'mcp',
          source: { kind: 'local', sourceId: 'hub', locator: id },
          versions: [
            {
              version: '1',
              manifestChecksum: '9'.repeat(64),
              runtimeBindings: { nova: { type: 'test' } },
            },
          ],
        }),
      ]),
    ),
    scenarios: new Map(),
  };
  const plan = compileDesign(scene, sources).plan!;
  sources.scenarios.set(scene.id, { document: scene, plan });
  const preview = vi.fn(async (body: unknown) =>
    compileDesign(workDesignSchema.parse((body as { document: WorkDesign }).document), sources),
  );
  const catalog = vi.fn(async () => ({ revision: '1', plans: [plan], blocked: [] }));
  const designs = {
    preview,
    catalog,
    async history() {
      return [
        {
          document: scene,
          plan,
          version: scene.version,
          checksum: plan.checksum,
          publishedAt: new Date().toISOString(),
        },
      ];
    },
    async role() {
      throw new Error('unexpected');
    },
  };
  const session = {
    id: scene.id,
    kind: scene.kind,
    version: scene.version,
    checksum: plan.checksum,
    goal,
    feedback,
    completedIds: ['spec'],
  };
  return {
    role,
    preview,
    catalog,
    session,
    admin: new DesignAssistant(designs),
    gateway: new SessionPlanner(designs),
  };
}

describe('按现有设计规划剩余工作', () => {
  beforeEach(() => {
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'true');
    vi.stubEnv('NOVA_DESIGN_MODEL_TOKEN', 'private-token');
    vi.stubEnv('NOVA_DESIGN_MODEL_URL', 'https://model.example/v1/chat/completions');
    vi.stubEnv('NOVA_DESIGN_MODEL', 'internal');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it('模拟反馈调整步骤和追加推理，完成项、写权限、原始说明及审批职责保留', async () => {
    const { admin } = fixture();
    const model = vi.fn(async (url: URL, request: RequestInit) => {
      expect(url.hostname).toBe('model.example');
      expect(request.body).toContain(feedback);
      expect(request.body).not.toContain('private-');
      expect(request.redirect).toBe('error');
      return respond(patch);
    });
    vi.stubGlobal('fetch', model);
    const result = await admin.plan(job);
    expect(result.baseChecksum).not.toEqual(result.checksum);
    expect(result.completedIds).toEqual(['spec']);
    expect(result.summary).toBe(summary);
    const doc = result.document;
    if (doc.kind !== 'scenario') throw new Error('expected scenario');
    expect(doc.steps.map((step) => step.id)).toEqual([
      'spec',
      'compare',
      'read',
      'add',
      'approve',
      'edit',
      'test',
    ]);
    expect(doc.steps[0]).toEqual(scene.steps[0]);
    expect(doc.steps[1]?.instructions).toContain(feedback);
    expect(doc.steps[1]?.instructions).toContain('处理 compare');
    expect(doc.steps[3]).toEqual({
      ...extra,
      kind: 'reason',
      capabilityIds: [],
      workspaceWrite: false,
    });
    expect(doc.steps.slice(-3)).toEqual(scene.steps.slice(-3));
    expect(doc.reviewer).toBe(scene.reviewer);
    expect(model).toHaveBeenCalledOnce();
  });
  it.each(['sdd-spec', 'tdd-red', 'implement', 'tdd-green', 'aidd-review'])(
    '限制 AI 调整 %s 实践步骤',
    async (stage) => {
      const { admin } = fixture();
      const key = stage + '-0123456789abcdef';
      const document = {
        ...scene,
        steps: scene.steps.map((s) => (s.id === 'compare' ? { ...s, id: key } : s)),
      };
      vi.stubGlobal('fetch', async () =>
        respond({ summary, steps: [{ id: key }, { id: 'read' }, ...patch.steps.slice(3)] }),
      );
      await expect(admin.plan({ ...job, document })).rejects.toThrow(/跨过/);
      vi.stubGlobal('fetch', async () =>
        respond({
          summary,
          steps: [{ id: 'read' }, { id: key, guidance: '变更' }, ...patch.steps.slice(3)],
        }),
      );
      await expect(admin.plan({ ...job, document })).rejects.toThrow(/不能修改/);
      vi.stubGlobal('fetch', async () =>
        respond({ summary, steps: [{ ...extra, id: key }, ...patch.steps] }),
      );
      await expect(admin.plan(job)).rejects.toThrow(/标记/);
    },
  );
  it('首次规划不要求先有反馈，团队不丢失原节点或人工审批', async () => {
    const { admin } = fixture();
    vi.stubGlobal('fetch', async () =>
      respond({ summary, nodes: [{ id: 'first', dependsOn: [] }, ...nodes] }),
    );
    const result = await admin.plan({ goal, document: team });
    expect(result.document).toMatchObject({
      nodes: [
        team.nodes[0],
        { ...team.nodes[2] },
        { ...team.nodes[1], dependsOn: ['first', 'back'] },
        team.nodes[3],
      ],
    });
    vi.stubGlobal('fetch', async () => respond({ summary, nodes }));
    const revised = await admin.plan(teamJob);
    expect(revised.document).toEqual(result.document);
  });
  it('拒绝越权、核验改动、跨关卡操作、删步和超预算', async () => {
    const { admin } = fixture();
    for (const illegal of [
      { ...patch, roleId: 'other' },
      { ...patch, maxTurns: 50 },
      { summary, steps: [{ id: 'spec' }, ...patch.steps] },
      { summary, steps: [...patch.steps, extra] },
      { summary, steps: patch.steps.slice(0, -1) },
      { summary, steps: [{ id: 'approve' }, ...patch.steps.filter((s) => s.id !== 'approve')] },
      {
        summary,
        steps: patch.steps.map((item) =>
          item.id === 'approve' ? { id: 'approve', guidance: '略过核验' } : item,
        ),
      },
      {
        summary,
        steps: patch.steps.map((item) =>
          item.id === 'read' ? { ...item, capabilityIds: ['other'] } : item,
        ),
      },
      {
        summary,
        steps: patch.steps.map((item) =>
          item.id === 'add' ? { ...item, workspaceWrite: true } : item,
        ),
      },
      { summary, steps: [...patch.steps, { ...extra, id: 'late' }] },
    ]) {
      vi.stubGlobal('fetch', async () => respond(illegal));
      await expect(admin.plan(job)).rejects.toMatchObject({ status: 502 });
    }
    vi.stubGlobal('fetch', async () => respond(patch));
    await expect(
      admin.plan({ ...job, document: { ...scene, maxTurns: scene.steps.length } }),
    ).rejects.toThrow('预算');
  });
  it('团队拒绝替换、删除、循环、重复或改动已完成节点', async () => {
    const { admin } = fixture();
    for (const invalid of [
      [...nodes, { id: 'first', dependsOn: [] }],
      nodes.slice(1),
      [{ id: 'different', dependsOn: ['first'] }, ...nodes.slice(1)],
      [{ id: 'back', dependsOn: [] }, ...nodes.slice(1)],
      [{ id: 'back', dependsOn: ['first', 'join'] }, ...nodes.slice(1)],
      [{ id: 'back', dependsOn: ['first', 'unknown'] }, ...nodes.slice(1)],
      [{ id: 'back', dependsOn: ['first'], reviewer: '改派' }, ...nodes.slice(1)],
    ]) {
      vi.stubGlobal('fetch', async () => respond({ summary, nodes: invalid }));
      await expect(admin.plan(teamJob)).rejects.toMatchObject({ status: 502 });
    }
  });
  it('无效完成集合、未授权入口和不可信模型不发出请求', async () => {
    const { admin, gateway, session } = fixture();
    const call = vi.fn();
    vi.stubGlobal('fetch', call);
    for (const completedIds of [
      ['compare'],
      ['invalid'],
      ['spec', 'spec'],
      scene.steps.map((s) => s.id),
    ]) {
      await expect(admin.plan({ ...job, completedIds })).rejects.toMatchObject({ status: 400 });
    }
    await expect(admin.plan({ ...teamJob, completedIds: ['front'] })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      admin.plan({ ...job, document: { ...scene, entrySkill: 'other' } }),
    ).rejects.toMatchObject({ status: 400 });
    vi.stubEnv('NOVA_DESIGN_MODEL_URL', 'http://model.example');
    await expect(admin.plan(job)).rejects.toMatchObject({ status: 503 });
    vi.stubEnv('NOVA_HUB_AUTH_ENABLED', 'false');
    await expect(gateway.plan(session)).rejects.toMatchObject({ status: 503 });
    expect(call).not.toHaveBeenCalled();
  });
  it('模型返回前角色发生变化时拒绝陈旧建议', async () => {
    const { admin, role } = fixture();
    vi.stubGlobal('fetch', async () => {
      role.metadata.version = '2';
      return respond(patch);
    });
    await expect(admin.plan(job)).rejects.toMatchObject({ status: 409 });
  });
  it('会话服务拒绝草稿和陈旧版本，建议无派单凭据，返回前再次检查线上目录', async () => {
    const { gateway, session, catalog } = fixture();
    const call = vi.fn(async () => respond(patch));
    vi.stubGlobal('fetch', call);
    await expect(gateway.plan({ ...session, document: scene })).rejects.toMatchObject({
      status: 400,
    });
    for (const change of [
      { version: '0' },
      { id: 'unknown' },
      { kind: 'team' },
      { checksum: 'f'.repeat(64) },
    ]) {
      await expect(gateway.plan({ ...session, ...change })).rejects.toMatchObject({ status: 409 });
    }
    expect(call).not.toHaveBeenCalled();
    const response = await gateway.plan(session);
    expect(response).toMatchObject({
      dispatchable: false,
      basis: 'published',
      baseChecksum: session.checksum,
    });
    expect(response).not.toHaveProperty('checksum');
    expect(response).not.toHaveProperty('plan');
    call.mockImplementationOnce(async () => {
      catalog.mockResolvedValueOnce({ revision: '2', plans: [], blocked: [] });
      return respond(patch);
    });
    await expect(gateway.plan(session)).rejects.toMatchObject({ status: 409 });
  });
});
