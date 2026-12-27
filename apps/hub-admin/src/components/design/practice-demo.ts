import type { WorkDesignRole } from '@nova-cbb/harness-contracts';
import { freshRole, type Team } from './model';
import { enterpriseScene } from './enterprise-scenes';
import {
  standardIds,
  methods,
  prepareRecipe,
  recipePreview,
  intentLabels,
  type CatalogEntry,
} from './workflow-presets';

export const demoRoleId = 'nova-practice-team';
export const demoVersion = '1.0.0';
const tracks = ['product', 'frontend', 'backend', 'test'] as const;
export function practiceRole() {
  const role = freshRole();
  role.metadata = {
    id: demoRoleId,
    displayName: '实践演示 · 研发团队',
    version: demoVersion,
    description: '独立演示角色。按场景装配已登记的实践技能，不申请设备、项目或工作区权限。',
  };
  for (const id of standardIds) {
    const category = id === 'nova-aidd' ? 'required' : 'optional';
    role.capabilities[category].push({
      id,
      range: demoVersion,
      configuration: {},
      reason: methods[id][0],
    });
  }
  return role;
}

/** Stable IDs allow the CLI to compare exact draft content without claiming an existing custom design. */
export function practiceDesigns(catalog: CatalogEntry[], resolved: WorkDesignRole) {
  const scenes = tracks.map((track) => {
    const scene = enterpriseScene(track === 'test' ? 'qa' : track, demoRoleId);
    scene.id = 'nova-practice-' + track;
    scene.name = '实践演示 · ' + intentLabels[track];
    scene.triggers = ['实践演示 ' + intentLabels[track]];
    scene.entrySkill = 'nova-aidd';
    scene.steps = [];
    scene.practices = [];
    const plan = recipePreview(scene, prepareRecipe(scene, track), resolved, catalog);
    if (plan.issues.length || plan.missing)
      throw Error(
        scene.id + ' 无法装配，请核对精确技能 ID、版本与角色授权。' + plan.issues.join(' '),
      );
    const steps = plan.change.steps.map((step, i) => ({
      ...step,
      id: step.id.replace(/[0-9a-f]{16}$/, (i + 1).toString(16).padStart(16, '0')),
    }));
    return { ...scene, ...plan.change, steps };
  });
  const team: Team = {
    id: 'nova-practice-delivery',
    kind: 'team',
    version: demoVersion,
    name: '实践演示 · 订单撤回联合交付',
    description:
      '产品规格通过后并行交给前端和后端，两个分支各自人工验收后再联调测试。仅演示技能编排，需另外确认项目和执行权限。',
    triggers: ['实践演示 订单撤回联合交付'],
    exclusions: [],
    nodes: scenes.map((scene, i) => ({
      id: tracks[i]!,
      scenarioId: scene.id,
      reviewer: scene.reviewer,
      dependsOn: i === 0 ? [] : i === 3 ? ['frontend', 'backend'] : ['product'],
    })),
  };
  return [...scenes, team];
}

/** Assemble a local candidate for collision checks before any write. Hub approval is verified separately. */
export function candidateRole(): WorkDesignRole {
  return {
    roleId: demoRoleId,
    roleVersion: demoVersion,
    denied: [],
    capabilities: standardIds.map((id) => ({
      id,
      type: 'skill',
      displayName: methods[id][0],
      version: demoVersion,
      level: id === 'nova-aidd' ? 'required' : 'optional',
    })),
  };
}
