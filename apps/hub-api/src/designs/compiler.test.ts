import { describe, it, expect } from 'vitest';
import {
  capabilitySchema,
  roleProfileSchema,
  workDesignSchema,
  workPlanSchema,
  type CapabilityType,
  type WorkDesign,
} from '@nova-cbb/harness-contracts';
import { compileDesign, describeRole, type DesignSources } from './compiler.js';

function sources(): DesignSources {
  const types: CapabilityType[] = ['skill', 'hook', 'mcp', 'plugin', 'agent', 'policy', 'pack'];
  const catalog = new Map(
    types.map((type) => [
      type,
      capabilitySchema.parse({
        id: type,
        type,
        name: type,
        displayName: type,
        source: { kind: 'local', sourceId: 'registry', locator: 'local' },
        versions: [
          {
            version: '1.0.0',
            manifestChecksum: '0'.repeat(64),
            runtimeBindings: { nova: { type } },
            dependencies: type === 'skill' ? [{ id: 'hook' }] : [],
          },
        ],
      }),
    ]),
  );
  const roles = new Map(
    ['root', 'developer'].map((id) => [
      id,
      roleProfileSchema.parse({
        apiVersion: 'harness.nova/v1',
        kind: 'RoleProfile',
        metadata: { id, displayName: id, version: '1.0.0' },
        runtime: { default: 'nova' },
        extends: id === 'root' ? [] : ['root'],
        capabilities:
          id === 'root'
            ? {
                required: [{ id: 'skill', configuration: { client: 'hidden' } }],
                recommended: [{ id: 'plugin' }],
              }
            : { optional: [{ id: 'mcp' }, { id: 'policy' }, { id: 'agent' }, { id: 'pack' }] },
      }),
    ]),
  );
  return { roles, catalog, scenarios: new Map() };
}

function scene() {
  return {
    id: 'implement',
    version: '1.0.0',
    kind: 'scenario',
    name: '交付服务',
    description: '',
    triggers: ['创建服务'],
    exclusions: ['仅供分析'],
    roleId: 'developer',
    entrySkill: 'skill',
    practices: ['sdd', 'tdd', 'aidd'],
    rules: ['使用严格类型'],
    steps: [
      {
        id: 'discover',
        name: '分析',
        kind: 'tool',
        instructions: '只读',
        output: '范围',
        capabilityIds: ['mcp', 'policy', 'pack', 'agent'],
      },
    ],
    inputs: [],
    deliverable: '接口',
    reviewer: '架构师',
    maxTurns: 12,
    timeoutMinutes: 15,
    maxRetries: 1,
  } satisfies WorkDesign;
}
function team() {
  return {
    kind: 'team',
    version: '1.1.0',
    id: 'team',
    name: '协作',
    description: '',
    triggers: [],
    exclusions: [],
    nodes: [['join', 'a', 'b'], ['a', 'base'], ['b', 'base'], ['base']].map(
      ([id, ...dependsOn]) => ({ id: id!, dependsOn, reviewer: '负责人', scenarioId: 'implement' }),
    ),
  } satisfies WorkDesign;
}

describe('设计编译', () => {
  it('轮次须覆盖每一步，编辑权限需显式申请并纳入发布摘要', () => {
    const input = scene(),
      src = sources();
    const plain = compileDesign(input, src);
    const write = compileDesign(
      { ...input, steps: input.steps.map((s) => ({ ...s, workspaceWrite: true })) },
      src,
    );
    expect(write.plan?.checksum).not.toBe(plain.plan?.checksum);
    expect(write.warnings.join()).toContain('编辑权限');
    expect(
      compileDesign(
        { ...input, maxTurns: 1, steps: [...input.steps, { ...input.steps[0]!, id: 'more' }] },
        src,
      ).issues.join(),
    ).toContain('轮次');
  });
  it('完整支持七类能力，依赖与已授权步骤分离，指纹随清单或权限变化', () => {
    const src = sources();
    const design = scene();
    expect(describeRole('developer', src).capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'skill', level: 'required' }),
        expect.objectContaining({ id: 'mcp', level: 'optional' }),
      ]),
    );
    const first = compileDesign(design, src).plan!;
    expect(workPlanSchema.parse(first)).toEqual(first);
    expect(first.nodes[0]!.capabilities.map((c) => c.type)).toEqual([
      'hook',
      'skill',
      'plugin',
      'mcp',
      'policy',
      'agent',
      'pack',
    ]);
    expect(first.nodes[0]!.steps[0]!.capabilityIds).not.toContain('hook');
    expect(JSON.stringify(first)).not.toContain('hidden');
    expect(compileDesign(design, src).plan).toEqual(first);
    src.catalog.get('hook')!.versions[0]!.manifestChecksum = 'a'.repeat(64);
    const updated = compileDesign(design, src).plan!;
    expect(updated.checksum).not.toBe(first.checksum);
    src.roles.get('root')!.permissions.push({
      id: 'read',
      effect: 'deny',
      action: 'write',
      resource: '*',
      conditions: {},
      enforced: true,
    });
    expect(compileDesign(design, src).plan!.checksum).not.toBe(updated.checksum);
  });
  it('入口允许选用可选技能，未使用的可选能力不加入执行计划', () => {
    const src = sources();
    const parent = src.roles.get('root')!.capabilities;
    parent.optional = parent.required;
    parent.required = [];
    const design = scene();
    design.steps[0]!.capabilityIds = ['mcp'];
    expect(compileDesign(design, src).plan?.nodes[0]?.capabilities.map((c) => c.id)).toEqual([
      'plugin',
      'hook',
      'skill',
      'mcp',
    ]);
  });
  it('阻断权限绕行、重复步骤、空动作与错误类型的入口', () => {
    const src = sources();
    const design = scene();
    expect(compileDesign({ ...design, entrySkill: 'mcp' }, src).issues[0]).toMatch('Skill');
    expect(compileDesign({ ...design, entrySkill: 'other' }, src).issues[0]).toMatch('许可');
    expect(
      compileDesign({ ...design, steps: [...design.steps, ...design.steps] }, src).issues[0],
    ).toMatch('重复');
    design.steps[0]!.capabilityIds = ['hook'];
    expect(compileDesign(design, src).issues[0]).toMatch('无权');
    design.steps[0]!.capabilityIds = [];
    expect(compileDesign(design, src).issues[0]).toMatch('工具步骤');
    src.roles.get('root')!.capabilities.denied.push('agent');
    expect(compileDesign(scene(), src).issues[0]).toMatch('无权');
  });
  it('阻断缺失版本、运行时冲突与互斥依赖', () => {
    const src = sources();
    src.catalog.get('skill')!.versions[0]!.conflicts = [
      { id: 'plugin', range: '*', reason: '冲突' },
    ];
    expect(compileDesign(scene(), src).issues[0]).toMatch('conflicts');
    src.catalog.get('skill')!.versions[0]!.conflicts = [];
    src.catalog.get('hook')!.versions[0]!.runtimeBindings = {};
    expect(compileDesign(scene(), src).issues[0]).toMatch('运行时');
    src.catalog.delete('hook');
    expect(compileDesign(scene(), src).issues[0]).toMatch('hook');
  });
  it('团队按依赖排序，拒绝环、断线、未发布与版本漂移', () => {
    const src = sources(),
      document = scene();
    expect(compileDesign(team(), src).issues[0]).toMatch('尚未发布');
    src.scenarios.set(document.id, { document, plan: compileDesign(document, src).plan! });
    const work = team();
    const plan = compileDesign(work, src).plan!;
    expect(plan.nodes.map((n) => n.id)).toEqual(['base', 'a', 'b', 'join']);
    expect(plan.nodes[3]).toMatchObject({
      reviewer: '负责人',
      dependsOn: ['a', 'b'],
      scenarioVersion: '1.0.0',
    });
    work.nodes[3]!.dependsOn = ['join'];
    expect(compileDesign(work, src).issues[0]).toMatch('循环');
    work.nodes[3]!.dependsOn = ['gone'];
    expect(compileDesign(work, src).issues[0]).toMatch('不存在');
    src.roles.get('developer')!.metadata.version = '1.0.1';
    expect(compileDesign(team(), src).issues[0]).toMatch('复核');
  });
  it('限制轮次、审批人和额外的模型字段', () => {
    for (const extra of [
      { maxTurns: 0 },
      { timeoutMinutes: 0 },
      { maxRetries: -1 },
      { reviewer: '  ' },
      { bypass: true },
    ]) {
      expect(workDesignSchema.safeParse({ ...scene(), ...extra }).success).toBe(false);
    }
  });
});
