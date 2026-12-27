import type { WorkDesignRole, WorkPlan } from '@nova-cbb/harness-contracts';
import { uid, type Scenario } from './model';
import type { Step } from './scene-flow';

/** 两个上限同时生效，每个新增步骤至少需要一次执行轮次。 */
export function reuseCapacity(scene: Scenario) {
  if (!Number.isInteger(scene.maxTurns) || scene.maxTurns < 1 || scene.maxTurns > 500) return 0;
  return Math.max(0, Math.min(64, scene.maxTurns) - scene.steps.length);
}

/** 只接受已发布目录中的独立场景，排除自己及团队内部的节点。 */
export function reuseSources(scene: Scenario, plans: WorkPlan[]) {
  return plans.filter((plan) => {
    const node = plan.nodes[0];
    return (
      plan.kind === 'scenario' &&
      plan.id !== scene.id &&
      plan.checksum &&
      plan.nodes.length === 1 &&
      node?.scenarioId === plan.id &&
      node.scenarioVersion === plan.version &&
      node.steps.length
    );
  });
}

/** 安装清单可能含有传递依赖，授权只能从目标角色的直接可用动作判断。 */
export function reuseOptions(scene: Scenario, plan: WorkPlan, allowed: WorkDesignRole | undefined) {
  if (!reuseSources(scene, [plan]).length) return [];
  const grants = new Map(
    allowed?.capabilities.filter((c) => !allowed.denied.includes(c.id)).map((c) => [c.id, c]),
  );
  const mismatched = !scene.roleId || scene.roleId !== allowed?.roleId;
  return plan.nodes[0]!.steps.map((step) => {
    const missing = step.capabilityIds.filter(
      (key) => !['skill', 'plugin', 'mcp'].includes(grants.get(key)?.type ?? ''),
    );
    const reason =
      step.kind === 'tool' && !step.capabilityIds.length
        ? '工具步骤未绑定能力'
        : step.capabilityIds.length && mismatched
          ? '请先加载当前角色的授权清单'
          : missing.length
            ? '当前角色无权调用或不支持直接调用 ' + missing.join('、')
            : '';
    const names = step.capabilityIds.map(
      (key) => (!mismatched && grants.get(key)?.displayName) || key,
    );
    return { step, reason, names };
  });
}

/** 按原顺序一次性生成独立副本，不隐式丢弃不可用能力或截断超预算的选择。 */
export function copySelectedSteps(
  scene: Scenario,
  plan: WorkPlan,
  allowed: WorkDesignRole | undefined,
  selected: string[],
): Step[] {
  const keys = new Set(selected);
  if (!keys.size || keys.size !== selected.length) throw Error('请重新选择步骤。');
  if (keys.size > reuseCapacity(scene)) throw Error('已超出步骤上限或可用轮次，请减少选择。');
  const options = reuseOptions(scene, plan, allowed);
  const chosen = options.filter((row) => keys.has(row.step.id));
  if (chosen.length !== keys.size || new Set(chosen.map((row) => row.step.id)).size !== keys.size)
    throw Error('来源已变化，请重新选择场景和步骤。');
  const blocked = chosen.find((row) => row.reason);
  if (blocked) throw Error(blocked.step.name + ' · ' + blocked.reason);
  const used = new Set([...scene.steps, ...options.map((row) => row.step)].map((step) => step.id));
  return chosen.map(({ step }) => {
    const prefix = uid('step');
    let id = prefix;
    for (let suffix = 1; used.has(id); suffix++) id = prefix + '-' + suffix;
    used.add(id);
    return {
      id,
      name: step.name,
      kind: step.kind,
      instructions: step.instructions,
      output: step.output,
      capabilityIds: [...step.capabilityIds],
      workspaceWrite: false,
    };
  });
}
