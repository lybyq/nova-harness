import { arrange, type Team, type Scenario } from './model';
import { kinds, type Step } from './scene-flow';
import type { WorkDesign, WorkPlan } from '@nova-cbb/harness-contracts';

export type SceneSummary = Pick<WorkPlan, 'id' | 'version' | 'name' | 'nodes'>;
/** A published team displays its pinned child releases even if newer scenes are available. */
export function frozenScenes(plan: WorkPlan): SceneSummary[] {
  const items = new Map<string, SceneSummary>();
  for (const node of plan.nodes) {
    items.set(node.scenarioId, {
      id: node.scenarioId,
      version: node.scenarioVersion,
      name: node.name,
      nodes: [node],
    });
  }
  return [...items.values()];
}
export interface PlanSuggestion {
  document: WorkDesign;
  summary: string;
  completedIds: string[];
  baseChecksum: string;
  checksum: string;
  warnings: string[];
}
export interface Milestone {
  id: string;
  name: string;
  parents: string[];
  evidence: string;
  detail: string;
}
export function milestones(design: WorkDesign, scenarios: SceneSummary[]): Milestone[] {
  if (design.kind === 'scenario')
    return design.steps.map((s, i) => ({
      id: s.id,
      name: s.name,
      parents: i ? [design.steps[i - 1]!.id] : [],
      evidence: s.output,
      detail: s.instructions,
    }));
  const plans = new Map(scenarios.map((s) => [s.id, s]));
  const { layers, pending } = arrange(design.nodes);
  return [...layers.flat(), ...pending].map((n) => {
    const plan = plans.get(n.scenarioId);
    return {
      id: n.id,
      name: plan?.name ?? n.scenarioId,
      parents: n.dependsOn,
      evidence: plan?.nodes[0]?.deliverable ?? '场景不可用',
      detail: '由 ' + n.reviewer + ' 人工验收',
    };
  });
}
export function simulate(rows: Milestone[], done: string[], id: string) {
  const row = rows.find((r) => r.id === id);
  if (!row || !row.parents.every((x) => done.includes(x))) return done;
  if (!done.includes(id)) return [...done, id];
  const next = new Set(done.filter((x) => x !== id));
  for (const r of rows) if (!r.parents.every((p) => next.has(p))) next.delete(r.id);
  return [...next];
}
function stepChanges(before: Step | undefined, after: Step) {
  const changes: string[] = [];
  if (before && before.kind !== after.kind)
    changes.push(`步骤类型由「${kinds[before.kind]}」改为「${kinds[after.kind]}」`);
  if (!before && after.kind !== 'reason') changes.push(kinds[after.kind]);
  const previous = new Set(before?.capabilityIds);
  const next = new Set(after.capabilityIds);
  const added = [...next].filter((id) => !previous.has(id));
  const removed = [...previous].filter((id) => !next.has(id));
  if (added.length) changes.push('新增能力 ' + added.join('、'));
  if (removed.length) changes.push('移除能力 ' + removed.join('、'));
  if ((before?.workspaceWrite === true) !== (after.workspaceWrite === true))
    changes.push(after.workspaceWrite ? '申请工作区写入权限' : '取消工作区写入申请');
  return changes;
}
export function describeDiff(
  before: Scenario | Team,
  after: Scenario | Team,
  scenarios: SceneSummary[],
) {
  const older = milestones(before, scenarios);
  const proposed = milestones(after, scenarios);
  return proposed.map((item, index) => {
    const i = older.findIndex((n) => n.id === item.id);
    const old = older[i];
    const changes: string[] = [];
    if (!old) changes.push('新增');
    else {
      if (before.kind === 'scenario' && index !== i) changes.push('原第 ' + (i + 1) + ' 步');
      if (item.detail !== old.detail || item.name !== old.name || item.evidence !== old.evidence)
        changes.push('内容调整');
      if (before.kind === 'team' && JSON.stringify(item.parents) !== JSON.stringify(old.parents))
        changes.push('依赖调整');
    }
    if (before.kind === 'scenario' && after.kind === 'scenario')
      changes.push(...stepChanges(before.steps[i], after.steps[index]!));
    return {
      ...item,
      changes,
      old,
      upstream: item.parents.map((id) => proposed.find((r) => r.id === id)?.name ?? id),
      previous: old?.parents.map((id) => older.find((r) => r.id === id)?.name ?? id),
    };
  });
}
