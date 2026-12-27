import type { WorkPlan } from '@nova-cbb/harness-contracts';
import { describe, expect, it } from 'vitest';
import { freshDesign, scenarioTemplate, copy, type Team } from './model';
import { frozenScenes, milestones, simulate, describeDiff } from './planning';
import { makeStep, reindex, adaptiveScene, composeTeam } from './scene-flow';

function team() {
  const base = freshDesign('team') as Team;
  base.nodes = ['verify', 'a', 'b', 'start'].map((id, i) => ({
    id,
    scenarioId: id,
    reviewer: '人审',
    dependsOn: [['a', 'b'], ['start'], ['start'], []][i]!,
  }));
  return base;
}
describe('演练与编排', () => {
  it('前置完成后允许并行，撤销一支保留其他分支并撤销下游', () => {
    const items = milestones(team(), []);
    expect(items.map((n) => n.id)).toEqual(['start', 'a', 'b', 'verify']);
    expect(simulate(items, [], 'verify')).toEqual([]);
    expect(simulate(items, [], 'ghost')).toEqual([]);
    const done = items.reduce((r, n) => simulate(items, r, n.id), [] as string[]);
    expect(done).toHaveLength(4);
    expect(simulate(items, done, 'a')).toEqual(['start', 'b']);
    expect(simulate(items, done, 'start')).toEqual([]);
  });
  it('团队规划显示前置依赖变化', () => {
    const original = team(),
      next = copy(original);
    next.nodes.find((n) => n.id === 'b')!.dependsOn.push('a');
    const changes = describeDiff(original, next, []).filter((r) => r.changes.length);
    expect(changes).toMatchObject([
      { id: 'b', upstream: ['start', 'a'], previous: ['start'], changes: ['依赖调整'] },
    ]);
  });
  it('逐步演练场景，不允许越过前置步骤', () => {
    const original = scenarioTemplate('analysis', 'qa');
    const items = milestones(original, []);
    expect(simulate(items, [], items[1]!.id)).toEqual([]);
    const done = items.reduce((r, n) => simulate(items, r, n.id), [] as string[]);
    expect(simulate(items, done, items[1]!.id)).toEqual([items[0]!.id]);
  });
  it('步骤移动后仍按 ID 对比类型、能力增减和工作区写入申请', () => {
    const original = scenarioTemplate('analysis', 'qa');
    original.steps[0]!.capabilityIds = ['read', 'search'];
    const next = copy(original);
    next.steps = reindex(next.steps, 0, 1);
    const step = next.steps[1]!;
    step.kind = 'tool';
    step.capabilityIds = ['search', 'inspect', 'verify'];
    step.workspaceWrite = true;
    expect(describeDiff(original, next, [])[1]?.changes).toEqual([
      '原第 1 步',
      '步骤类型由「AI 研判」改为「调用能力」',
      '新增能力 inspect、verify',
      '移除能力 read',
      '申请工作区写入权限',
    ]);
    expect(describeDiff(next, original, [])[0]?.changes).toContain('取消工作区写入申请');
  });
  it('能力顺序变化和将未设置的写入权限明确为只读不计为变更', () => {
    const original = scenarioTemplate('analysis', 'qa');
    const step = original.steps[0]!;
    step.capabilityIds = ['search', 'read'];
    delete step.workspaceWrite;
    const next = copy(original);
    next.steps[0]!.capabilityIds.reverse();
    next.steps[0]!.workspaceWrite = false;
    expect(describeDiff(original, next, [])[0]?.changes).toEqual([]);
  });
  it('新增调用步骤时一并提示申请的能力和写入权限', () => {
    const original = scenarioTemplate('analysis', 'qa');
    const next = copy(original);
    next.steps.unshift({ ...makeStep('tool'), capabilityIds: ['verify'], workspaceWrite: true });
    expect(describeDiff(original, next, [])[0]?.changes).toEqual([
      '新增',
      '调用能力',
      '新增能力 verify',
      '申请工作区写入权限',
    ]);
  });
  it('新规划步骤保持只读，差异包含补充说明与顺序，拖动保留步骤权限', () => {
    const original = scenarioTemplate('nest', 'backend');
    const addition = makeStep('plan');
    expect(addition.capabilityIds).toEqual([]);
    expect(addition.kind).toBe('reason');
    expect(addition.workspaceWrite).not.toBe(true);
    const next = copy(original);
    next.steps[0]!.instructions += '补充验收例';
    next.steps.splice(1, 0, addition);
    const diff = describeDiff(original, next, []);
    expect(diff[0]?.changes).toContain('内容调整');
    expect(diff[1]?.changes).toEqual(['新增']);
    expect(diff[2]?.changes).toContain('原第 2 步');
    next.steps[0]!.workspaceWrite = true;
    const moved = reindex(next.steps, 0, 1);
    expect(moved[1]).toBe(next.steps[0]);
    expect(moved[1]?.workspaceWrite).toBe(true);
    expect(reindex(moved, 0, 90)).toBe(moved);
  });
});
describe('快速创建', () => {
  it('目标驱动模板包含拆解和核验，不预先申请工具或写入', () => {
    const scene = adaptiveScene('product');
    expect(scene.steps[0]?.name).toContain('拆解');
    expect(scene.steps.at(-1)?.kind).toBe('check');
    expect(scene.steps.every((s) => !s.workspaceWrite && !s.capabilityIds.length)).toBe(true);
  });
  it('按用户顺序生成串行、并行或汇合，继承场景的验收职责', () => {
    const ids = ['spec', 'back', 'front', 'qa'];
    const plans: WorkPlan[] = ids
      .map((id) => {
        const scene = scenarioTemplate('analysis', 'product');
        const node = {
          ...scene,
          id,
          scenarioId: id,
          reviewer: id + '审批',
          scenarioVersion: '1',
          roleVersion: '1',
          capabilities: [],
          dependsOn: [],
        };
        return { ...scene, id, checksum: id, nodes: [node] };
      })
      .reverse();
    const graph = composeTeam(ids, plans, 'fork');
    const nodes = graph.nodes;
    expect(nodes.map((n) => n.scenarioId)).toEqual(ids);
    expect(nodes.map((n) => n.dependsOn)).toEqual([
      [],
      [nodes[0]!.id],
      [nodes[0]!.id],
      [nodes[1]!.id, nodes[2]!.id],
    ]);
    expect(nodes[3]?.reviewer).toBe('qa审批');
    const ordered = composeTeam(ids, plans, 'series').nodes;
    expect(ordered[3]?.dependsOn).toEqual([ordered[2]!.id]);
    expect(composeTeam(ids, plans, 'parallel').nodes.every((n) => !n.dependsOn.length)).toBe(true);
    expect(() => composeTeam(ids.slice(0, 2), plans, 'fork')).toThrow();
    expect(() => composeTeam([...ids, 'unknown'], plans, 'series')).toThrow();
    expect(() => composeTeam([...ids, 'back'], plans, 'parallel')).toThrow();
  });
});
it('已发布团队展示锁定的场景版本，不用当前目录替换历史交接内容', () => {
  const scene = scenarioTemplate('analysis', 'ops');
  const frozen = frozenScenes({
    id: 't',
    kind: 'team',
    name: '历史团队',
    description: '',
    triggers: [],
    exclusions: [],
    version: '2',
    checksum: 'x',
    nodes: [
      {
        ...scene,
        id: 'earlier',
        scenarioId: 'impact',
        scenarioVersion: '1.0.0',
        roleVersion: '3',
        capabilities: [],
        dependsOn: [],
        deliverable: '旧交付材料',
      },
    ],
  });
  expect(frozen).toMatchObject([
    { id: 'impact', version: '1.0.0', nodes: [{ roleVersion: '3', deliverable: '旧交付材料' }] },
  ]);
});
