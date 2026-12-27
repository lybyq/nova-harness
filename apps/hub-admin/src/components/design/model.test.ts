import { describe, it, expect } from 'vitest';
import { trialRoutes } from './model';
import type { WorkPlan } from '@nova-cbb/harness-contracts';
it('选路试算处理全角、同分、无命中和排除规则', () => {
  const plan: WorkPlan = {
    id: 'dev',
    kind: 'scenario',
    name: '变更',
    version: '1',
    description: '',
    checksum: 'x',
    triggers: ['API'],
    exclusions: ['只读'],
    nodes: [],
  };
  expect(trialRoutes([plan], 'ＡＰＩ').winner?.id).toBe('dev');
  expect(trialRoutes([plan, { ...plan, id: 'next' }], 'API').winner).toBeUndefined();
  expect(trialRoutes([plan], 'API 只读').hits).toBe(0);
  expect(trialRoutes([plan], '查订单').unmatched).toBe(1);
});
import { arrange, scenarioTemplate, problems, nextVersion } from './model';
describe('可视化编排', () => {
  it('串行、并行、汇合和循环', () => {
    const nodes = ['a', 'b', 'c', 'd'].map((id, i) => ({
      id,
      scenarioId: id,
      dependsOn: [[], ['a'], ['a'], ['b', 'c']][i]!,
      reviewer: '人审',
    }));
    expect(arrange(nodes).layers.map((l) => l.map((n) => n.id))).toEqual([
      ['a'],
      ['b', 'c'],
      ['d'],
    ]);
    nodes[0]!.dependsOn = ['d'];
    expect(arrange(nodes).pending).toHaveLength(4);
  });
  it('预设不能代选入口或自动开启编辑授权', () => {
    const s = scenarioTemplate('nest', 'engineer');
    expect(problems(s).join()).toContain('启动 Skill');
    expect(s.steps.some((step) => step.workspaceWrite)).toBe(false);
    s.entrySkill = 'approved';
    expect(problems(s)).toEqual([]);
    s.maxTurns = 1;
    expect(problems(s).join()).toContain('轮次');
    expect(nextVersion('1.0.12')).toBe('1.0.13');
  });
});
