import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import type { Scenario } from './model';
import { actionsFor } from './useSceneSteps';
import type { Practice } from './practices';

export const skillHint: Record<Practice, string> = {
  sdd: '可将 OpenSpec 工作流技能绑定到确认规格步骤。',
  tdd: '可将 Superpowers 的 test-driven-development 绑定到红灯、实现或绿灯步骤。',
  aidd: '可将 gstack 的 review 绑定到独立评审步骤，qa 绑定到浏览器验收步骤。',
};

export function roleSkills(roleId: string, role?: WorkDesignRole) {
  return actionsFor(roleId, role).filter((item) => item.type === 'skill');
}

export type SkillDraft = ReadonlyMap<string, readonly string[]>;

/** 只替换由当前角色提供的技能，保留原顺序、其他能力和工作区写入设置。 */
export function bindSkills(
  scene: Pick<Scenario, 'steps' | 'roleId'>,
  edits: SkillDraft,
  role?: WorkDesignRole,
) {
  const allowed = new Set(roleSkills(scene.roleId, role).map((item) => item.id));
  const issues: string[] = [];
  const steps = scene.steps.map((step) => {
    const chosen = edits.get(step.id);
    if (!chosen) return step;
    if (!role || role.roleId !== scene.roleId || chosen.some((id) => !allowed.has(id))) {
      issues.push('「' + step.name + '」所选技能不在当前角色许可范围内。请刷新角色并重新选择。');
      return step;
    }
    const keep = step.capabilityIds.filter((id) => !allowed.has(id) || chosen.includes(id));
    const capabilityIds = [...new Set([...keep, ...chosen])];
    if (capabilityIds.length > 128)
      issues.push('「' + step.name + '」能力超过 128 项，请减少绑定。');
    if (!capabilityIds.length && step.kind === 'tool')
      issues.push('「' + step.name + '」是调用能力步骤，请至少保留一项能力。');
    return { ...step, capabilityIds };
  });
  return { steps, issues };
}
