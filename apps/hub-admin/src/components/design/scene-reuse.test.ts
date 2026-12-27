import { describe, it, expect } from 'vitest';
import type { WorkDesignRole, WorkPlan } from '@nova-cbb/harness-contracts';
import { scenarioTemplate } from './model';
import { makeStep } from './scene-flow';
import { copySelectedSteps, reuseCapacity, reuseOptions, reuseSources } from './scene-reuse';

function fixture() {
  const scene = scenarioTemplate('analysis', 'target');
  const role: WorkDesignRole = {
    roleId: scene.roleId,
    roleVersion: '1',
    denied: ['denied'],
    capabilities: [
      { id: 'query', type: 'mcp' },
      { id: 'rules', type: 'skill' },
      { id: 'editor', type: 'plugin' },
      { id: 'hook', type: 'hook' },
      { id: 'denied', type: 'skill' },
    ].map((item) => ({
      ...item,
      version: '1',
      level: 'required',
      displayName: item.id,
    })) as WorkDesignRole['capabilities'],
  };
  const source: WorkPlan = {
    kind: 'scenario',
    id: 'source',
    name: '另一个场景',
    description: '',
    version: '2',
    checksum: 'published',
    triggers: [],
    exclusions: [],
    nodes: [
      {
        id: 'source',
        name: '来源',
        scenarioId: 'source',
        scenarioVersion: '2',
        roleId: 'other',
        roleVersion: '3',
        entrySkill: 'private-entry',
        reviewer: '原审批人',
        deliverable: '检验结果',
        rules: ['旧规则'],
        practices: ['sdd'],
        dependsOn: [],
        inputs: [],
        capabilities: [],
        maxTurns: 12,
        timeoutMinutes: 5,
        maxRetries: 0,
        steps: [
          { ...makeStep('reason'), id: 'start' },
          {
            ...makeStep('tool'),
            id: 'read',
            capabilityIds: ['query', 'rules', 'editor'],
            workspaceWrite: true,
          },
          { ...makeStep('tool'), id: 'deny', capabilityIds: ['query', 'denied'] },
          { ...makeStep('tool'), id: 'unknown', capabilityIds: ['private'] },
          { ...makeStep('tool'), id: 'hook', capabilityIds: ['hook'] },
          { ...makeStep('check'), id: 'end' },
        ],
      },
    ],
  };
  return { scene, source, role };
}

describe('从已发布场景复用步骤', () => {
  it('排除当前场景、团队、无有效发布信息的来源', () => {
    const { scene, source } = fixture();
    const self = {
      ...source,
      id: scene.id,
      nodes: [{ ...source.nodes[0]!, scenarioId: scene.id }],
    };
    expect(
      reuseSources(scene, [
        self,
        { ...source, kind: 'team' },
        { ...source, checksum: '' },
        { ...source, version: '3' },
        { ...source, nodes: [] },
        source,
      ]),
    ).toEqual([source]);
    expect(() => copySelectedSteps(scene, self, undefined, ['start'])).toThrow('来源');
  });
  it('复用部分步骤按原序生成新 ID、丢弃编辑授权，保留获准的三个动作类型', () => {
    const { scene, source, role } = fixture();
    const original = JSON.stringify({ scene, source });
    const steps = copySelectedSteps(scene, source, role, ['end', 'read', 'start']);
    expect(steps.map((step) => step.kind)).toEqual(['reason', 'tool', 'check']);
    const oldIds = [...scene.steps, ...source.nodes[0]!.steps].map((step) => step.id);
    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
    expect(steps.every((step) => !oldIds.includes(step.id) && step.workspaceWrite === false)).toBe(
      true,
    );
    expect(steps[1]!.capabilityIds).toEqual(['query', 'rules', 'editor']);
    expect(steps[1]).not.toHaveProperty('reviewer');
    expect(steps[1]).not.toHaveProperty('entrySkill');
    expect(steps[1]).not.toHaveProperty('rules');
    steps[1]!.capabilityIds.pop();
    steps[0]!.instructions = '修改副本';
    expect(JSON.stringify({ scene, source })).toBe(original);
  });
  it('缺少授权、角色错配、禁止项或不能直接调用的能力均阻断整次插入', () => {
    const { scene, source, role } = fixture();
    expect(reuseOptions(scene, source, role).map((row) => Boolean(row.reason))).toEqual([
      false,
      false,
      true,
      true,
      true,
      false,
    ]);
    for (const id of ['deny', 'unknown', 'hook'])
      expect(() => copySelectedSteps(scene, source, role, ['start', id])).toThrow('无权');
    expect(() => copySelectedSteps(scene, source, undefined, ['read'])).toThrow('授权');
    expect(() => copySelectedSteps(scene, source, { ...role, roleId: 'other' }, ['read'])).toThrow(
      '授权',
    );
    expect(() => copySelectedSteps(scene, source, { ...role, capabilities: [] }, ['read'])).toThrow(
      '无权',
    );
    expect(() => copySelectedSteps(scene, source, role, ['missing'])).toThrow('来源');
    expect(() => copySelectedSteps(scene, source, role, ['start', 'start'])).toThrow('选择');
    expect(() => copySelectedSteps(scene, source, role, [])).toThrow('选择');
  });
  it('允许恰好用完轮次或填满 64 步，拒绝超额导入且不截断', () => {
    const { scene, source, role } = fixture();
    scene.maxTurns = scene.steps.length + 2;
    expect(reuseCapacity(scene)).toBe(2);
    expect(copySelectedSteps(scene, source, role, ['start', 'end'])).toHaveLength(2);
    expect(() => copySelectedSteps(scene, source, role, ['start', 'read', 'end'])).toThrow('上限');
    scene.steps = Array.from({ length: 63 }, () => makeStep('reason'));
    scene.maxTurns = 100;
    expect(reuseCapacity(scene)).toBe(1);
    expect(() => copySelectedSteps(scene, source, role, ['start', 'end'])).toThrow('上限');
    scene.steps.push(...copySelectedSteps(scene, source, role, ['start']));
    expect(reuseCapacity(scene)).toBe(0);
    expect(() => copySelectedSteps(scene, source, role, ['start'])).toThrow('上限');
    expect(reuseCapacity({ ...scene, maxTurns: Number.NaN })).toBe(0);
  });
});
