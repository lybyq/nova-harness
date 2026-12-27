import type { Track } from './enterprise-scenes';
import { blankStep, freshDesign, uid, type Scenario, type Team } from './model';
import type { WorkPlan } from '@nova-cbb/harness-contracts';

export const kinds = { reason: 'AI 研判', tool: '调用能力', check: '结果核验' };
export type Step = Scenario['steps'][number];
export const presets = {
  reason: ['AI 研判', '判断已知信息、缺失的证据和需要澄清的问题。', '结论及依据'],
  plan: [
    'AI 自主拆解',
    '根据目标、已确认事实与可用能力拆分子任务，说明依赖、验收标准、剩余预算和风险。收到新证据后，保留已完成项，修订未开工部分。不得变更权限、跳过核验或自行批准。缺少授权或资料时暂停并请求确认。',
    '含依赖、证据与未决事项的任务清单',
  ],
  tool: ['调用能力', '只使用本步授权的能力。发生错误或结果不明时暂停并报告。', '已核实的调用结果'],
  check: [
    '结果核验',
    '逐项检查交付物及其依据。缺少证据时列出缺口，不得声称通过。',
    '验收结论与证据',
  ],
} as const;
export type Preset = keyof typeof presets;
export function makeStep(key: Preset): Step {
  const [name, instructions, output] = presets[key];
  return { ...blankStep(), kind: key === 'plan' ? 'reason' : key, name, instructions, output };
}
export function reindex(steps: Step[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || !steps[from] || !steps[to]) return steps;
  const next = [...steps];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
export type Pattern = 'series' | 'parallel' | 'fork';
export type StartMode = 'blank' | 'ai' | 'analysis' | 'nest' | 'adaptive' | Pattern | Track;
/** Keep the user's selection order when forming an editable dependency graph. */
export function composeTeam(selection: string[], catalog: WorkPlan[], pattern: Pattern): Team {
  if (!selection.length || selection.length > 64 || new Set(selection).size !== selection.length)
    throw Error('请重新选择场景，最多 64 个，不能重复。');
  if (pattern === 'fork' && selection.length < 4)
    throw Error('分支汇合需要先选起始场景、至少两个并行场景和最终验收场景。');
  const team = freshDesign('team') as Team;
  const ids = selection.map(() => uid('stage'));
  team.nodes = selection.map((scenarioId, i) => {
    const plan = catalog.find((p) => p.kind === 'scenario' && p.id === scenarioId);
    if (!plan?.nodes[0]) throw Error('场景已失效，请刷新目录并重新选择。');
    const dependsOn =
      pattern === 'parallel' || i === 0
        ? []
        : pattern === 'series'
          ? [ids[i - 1]!]
          : i === ids.length - 1
            ? ids.slice(1, -1)
            : [ids[0]!];
    return { id: ids[i]!, scenarioId, dependsOn, reviewer: plan.nodes[0].reviewer };
  });
  return team;
}
export function adaptiveScene(role: string): Scenario {
  const scene = freshDesign('scenario', role) as Scenario;
  return {
    ...scene,
    name: '目标驱动的任务分析',
    description: '根据任务目标拆解工作，按证据修订剩余安排。',
    inputs: ['本次目标与验收要求', '已知限制和可用材料'],
    rules: [
      '先确认约束和未知项，再规划。缺少关键上下文时暂停询问。',
      '仅使用本步已授权的动作，保留已经验收的结果。',
    ],
    deliverable: '方案、阶段结论与证据清单',
    steps: [
      makeStep('plan'),
      {
        ...makeStep('reason'),
        name: '按计划分析',
        instructions:
          '根据上一步清单，按依赖逐项分析。记录每个结论的依据，将缺少的信息明确列为阻塞项。',
        output: '阶段结果与阻塞项',
      },
      {
        ...makeStep('reason'),
        name: '根据反馈调整',
        instructions:
          '依据已获取的证据，检查原方案的假设。仅调整未完成项，需要扩权或新审批时停下，列明原因。',
        output: '修订后的结论和待确认事项',
      },
      makeStep('check'),
    ],
  };
}
