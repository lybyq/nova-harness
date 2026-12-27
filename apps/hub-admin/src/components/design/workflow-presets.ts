import type { WorkDesignRole, RoleProfile } from '@nova-cbb/harness-contracts';
import type { Capability } from '../../types';
import { uid, type Scenario, type RoleRow } from './model';
import {
  policies,
  preferences,
  previewPractice,
  fragments,
  fragmentOf,
  type Practice,
  type Fragment,
} from './practices';
import { roleSkills } from './practice-skills';
import type { Step } from './scene-flow';

/** Standard IDs come from the Hub catalog. Display names are never used as identifiers. */
export const methods = {
  'nova-discovery': [
    '需求澄清',
    '区分业务目标、规则和未确认假设。逐条核实角色权限、范围和例外。',
    '已确认范围、问题清单和引用',
  ],
  'nova-plan': [
    '实施计划',
    '按依赖拆解任务。指定每步产物、完成标准、失败处理、时间预算与停止条件。',
    '含依赖、检查点和回退方式的计划',
  ],
  'nova-debug': [
    '系统排障',
    '保留复现输入与环境，逐项验证根因，区分已证实和待排除项。确认根因前不要直接改代码。',
    '最小复现、根因证据与影响范围',
  ],
  'nova-sdd': ['OpenSpec 规格', fragments['sdd-spec'].instructions, fragments['sdd-spec'].output],
  'nova-tdd': ['Superpowers · TDD', fragments['tdd-red'].instructions, fragments['tdd-red'].output],
  'nova-review': [
    '代码评审',
    '依据差异检查正确性、异常路径、权限和回归。标注可复现路径与优先级，不自动批准。',
    '按严重程度排列的发现、位置与验证方式',
  ],
  'nova-qa': [
    '浏览器 QA',
    '在获准环境核对交互、业务数据和网络响应。记录失败复现路径，不操作真实生产数据。',
    '浏览器验证记录、脱敏截图或 trace',
  ],
  'nova-verify': [
    '交付验证',
    '核实本次变更对应的测试、构建与流水线证据，区分已执行、失败、跳过和无法验证的项目。',
    '对应提交的验证记录与未覆盖项',
  ],
  'nova-design-review': [
    '设计评审',
    '对照业务流程、组件库规范和界面状态检查交互、可访问性与响应式表现。',
    '设计偏差与修复建议',
  ],
  'nova-eng-review': [
    '工程评审',
    '核实分层、依赖、接口契约、数据一致性、故障恢复和可观测性，指出缺口。',
    '工程风险、兼容方案和验收依据',
  ],
  'nova-aidd': [
    'AI 交付复核',
    fragments['aidd-review'].instructions,
    fragments['aidd-review'].output,
  ],
} as const;
export type StandardSkill = keyof typeof methods;
export const standardIds = Object.keys(methods) as StandardSkill[];
export const intentLabels = {
  product: '产品规格',
  frontend: '前端',
  backend: '后端',
  test: '测试',
  fix: '缺陷修复',
  review: '独立评审',
} as const;
export type Intent = keyof typeof intentLabels;
export const intents = Object.keys(intentLabels) as Intent[];
const business = {
  review: [
    '整理评审对象',
    '明确目标版本与变更范围，区分现有行为和本次变化。',
    '变更范围与版本清单',
  ],
  product: [
    '整理 PRD 与原型',
    '对照 Wiki 和系统画像产出 PRD，若有 Jira 则核对需求差异，标注原型的交互和数据来源。',
    'PRD、原型和验收场景',
  ],
  frontend: [
    '实现页面与服务',
    '按内网 Vue 3、Vite、TypeScript 和组件库规范交付。对照 YApi 检查请求类型、权限、异常与空态。',
    '页面、服务、类型和变更说明',
  ],
  backend: [
    '实现业务接口',
    '按 NestJS、TypeScript、参数校验和工程约定交付。先核实获准环境，输出接口契约与 YApi 更新建议。',
    '接口实现、契约、迁移与回滚说明',
  ],
  test: [
    '执行测试用例',
    '对照业务规则和接口契约设计正反例，核对状态迁移、重复提交和数据一致性。',
    '测试数据依据、结果与缺陷列表',
  ],
  fix: [
    '最小修复',
    '围绕已验证的根因做最小修改，保持接口兼容并列出回归范围。',
    '修复差异、关联用例与回滚方式',
  ],
} as const;
type Slot = StandardSkill | 'implement' | 'green';
const recipes: Record<Intent, Slot[]> = {
  product: [
    'nova-discovery',
    'nova-sdd',
    'nova-plan',
    'implement',
    'nova-design-review',
    'nova-verify',
    'nova-aidd',
  ],
  frontend: [
    'nova-discovery',
    'nova-sdd',
    'nova-plan',
    'nova-tdd',
    'implement',
    'green',
    'nova-design-review',
    'nova-review',
    'nova-qa',
    'nova-verify',
    'nova-aidd',
  ],
  backend: [
    'nova-discovery',
    'nova-sdd',
    'nova-plan',
    'nova-tdd',
    'implement',
    'green',
    'nova-eng-review',
    'nova-review',
    'nova-verify',
    'nova-aidd',
  ],
  test: ['nova-plan', 'implement', 'nova-qa', 'nova-verify', 'nova-aidd'],
  fix: [
    'nova-debug',
    'nova-plan',
    'nova-tdd',
    'implement',
    'green',
    'nova-review',
    'nova-verify',
    'nova-aidd',
  ],
  review: [
    'nova-eng-review',
    'nova-design-review',
    'nova-review',
    'nova-qa',
    'nova-verify',
    'nova-aidd',
  ],
};
export function packFor(intent: Intent) {
  return recipes[intent].filter((id): id is StandardSkill => id !== 'implement' && id !== 'green');
}
export type CatalogEntry = Pick<Capability, 'id' | 'type' | 'versions'>;
export function catalogIssue(catalog: CatalogEntry[], id: string) {
  const item = catalog.find((c) => c.id === id);
  if (!item) return '目录未登记';
  if (item.type !== 'skill') return '同名 ID 不是技能';
  if (!item.versions.length) return '无可用版本';
  return '';
}
export function coveredLevels(role: RoleProfile, rows: RoleRow[]) {
  const byId = new Map(
    rows.map((row) => [row.id, row.versions.find((v) => v.published)?.document]),
  );
  const missing = new Set<string>(),
    seen = new Set<string>(),
    levels = new Map<string, string>();
  function visit(node: RoleProfile) {
    if (seen.has(node.metadata.id)) return;
    seen.add(node.metadata.id);
    for (const id of node.extends) {
      const parent = byId.get(id);
      if (!parent) missing.add(id);
      else visit(parent);
    }
    for (const key of ['optional', 'recommended', 'required'] as const)
      for (const item of node.capabilities[key])
        if (levels.get(item.id) !== 'denied') levels.set(item.id, key);
    for (const id of node.capabilities.denied) levels.set(id, 'denied');
  }
  visit(role);
  return { levels, missing };
}
export function packCandidates(
  ids: StandardSkill[],
  catalog: CatalogEntry[],
  chosen: ReadonlyMap<string, string>,
) {
  return ids.map((id) => ({
    id,
    issue:
      chosen.get(id) === 'denied'
        ? '角色已禁用'
        : catalogIssue(catalog, id) || (chosen.has(id) ? '已配置' : ''),
  }));
}
export const approaches: Partial<Record<StandardSkill, string>> = {
  'nova-sdd': 'OpenSpec',
  'nova-discovery': 'Superpowers · 澄清',
  'nova-plan': 'Superpowers · 计划',
  'nova-debug': 'Superpowers · 排障',
  'nova-tdd': 'Superpowers · TDD',
  'nova-review': 'gstack · review',
  'nova-qa': 'gstack · qa',
  'nova-design-review': 'gstack · 设计',
  'nova-eng-review': 'gstack · 工程',
};
const stageIds: Partial<Record<Slot, Fragment>> = {
  'nova-sdd': 'sdd-spec',
  'nova-tdd': 'tdd-red',
  green: 'tdd-green',
  'nova-aidd': 'aidd-review',
};
export type RecipeLine = {
  slot: Slot;
  enabled: boolean;
  name: string;
  target: string;
  skill: string;
  standard: StandardSkill | '';
  step: Step;
};
function existing(scene: Scenario, prefix: string) {
  return scene.steps.find(
    (step) =>
      step.id.startsWith(prefix + '-') && /^[0-9a-f]{16}$/.test(step.id.slice(prefix.length + 1)),
  );
}
/** The same scene may already contain standard or customized steps. Only exact stage IDs are reused. */
export function prepareRecipe(scene: Scenario, intent: Intent): RecipeLine[] {
  return recipes[intent].map((slot) => {
    const fragment = stageIds[slot];
    const prefix = fragment ?? slot;
    const known = existing(scene, prefix);
    const candidate =
      slot === 'implement'
        ? (known ?? scene.steps.find((s) => s.workspaceWrite && !fragmentOf(s)))
        : known;
    const standard = slot === 'implement' ? '' : slot === 'green' ? 'nova-tdd' : slot;
    const [name, instructions, output] =
      slot === 'implement'
        ? business[intent]
        : slot === 'green'
          ? ['绿灯 · 同例通过', fragments['tdd-green'].instructions, fragments['tdd-green'].output]
          : slot === 'nova-tdd'
            ? ['红灯 · 首次失败', fragments['tdd-red'].instructions, fragments['tdd-red'].output]
            : methods[slot];
    const kind = fragment
      ? fragments[fragment].kind
      : slot === 'implement' ||
          slot === 'nova-plan' ||
          slot === 'nova-discovery' ||
          slot === 'nova-debug'
        ? 'reason'
        : 'check';
    return {
      slot,
      name,
      enabled: true,
      standard,
      skill: standard,
      target: candidate?.id ?? '',
      step: {
        id: uid(prefix),
        name,
        kind,
        instructions,
        output,
        workspaceWrite: false,
        capabilityIds: [],
      },
    };
  });
}
export function templateSkills(
  scene: Scenario,
  role: WorkDesignRole | undefined,
  catalog: CatalogEntry[],
) {
  return roleSkills(scene.roleId, role).filter((s) =>
    catalog.some(
      (item) =>
        item.id === s.id &&
        item.type === 'skill' &&
        item.versions.some((v) => v.version === s.version),
    ),
  );
}
export function recipePreview(
  scene: Scenario,
  rows: RecipeLine[],
  role: WorkDesignRole | undefined,
  catalog: CatalogEntry[],
) {
  const active = rows.filter((r) => r.enabled);
  const allowed = new Map(templateSkills(scene, role, catalog).map((s) => [s.id, s]));
  const issues: string[] = [];
  const options = preferences(scene);
  const steps = [...scene.steps];
  const inserted = new Set<string>();
  const selected = new Set<string>();
  let last = -1;
  const stages = new Map<Slot, number>();
  function enable(k: Practice) {
    if (options.enabled.includes(k)) return;
    options.enabled.push(k);
    if (!options.notes[k]) options.notes[k] = policies[k].rule;
  }
  if (active.some((r) => r.slot === 'nova-aidd')) enable('aidd');
  const detail = active.map((row, i) => {
    if (row.slot === 'nova-sdd') enable('sdd');
    if (row.slot === 'nova-tdd' || row.slot === 'green') enable('tdd');
    const skill = allowed.get(row.skill);
    const missing =
      !row.skill || skill
        ? ''
        : role?.denied.includes(row.skill)
          ? '角色已禁用'
          : catalogIssue(catalog, row.skill) ||
            (roleSkills(scene.roleId, role).some((s) => s.id === row.skill)
              ? '角色版本与目录不一致'
              : '角色未授权');
    let index = steps.findIndex((s) => s.id === row.target);
    if (!row.target) {
      const next = active.slice(i + 1).find((r) => r.target);
      const before = next ? steps.findIndex((s) => s.id === next.target) : -1;
      index = before >= 0 ? before : row.slot === 'green' ? last + 1 : steps.length;
      steps.splice(index, 0, { ...row.step, capabilityIds: [] });
      inserted.add(row.step.id);
    }
    const step = steps[index];
    if (!step) issues.push('步骤已变化，请重新选择「' + row.name + '」的位置。');
    else {
      if (index < last) issues.push('「' + row.name + '」位置早于它的上游，请重选执行步骤。');
      if (skill && !step.capabilityIds.includes(skill.id)) {
        if (step.capabilityIds.length >= 128) issues.push('「' + step.name + '」能力已达 128 项。');
        else {
          steps[index] = { ...step, capabilityIds: [...step.capabilityIds, skill.id] };
          selected.add(step.id);
        }
      }
    }
    last = index;
    stages.set(row.slot, index);
    return { slot: row.slot, missing, skill, stepId: step?.id };
  });
  const red = stages.get('nova-tdd'),
    green = stages.get('green'),
    implementation = stages.get('implement');
  if (red !== undefined || green !== undefined) {
    if (
      red === undefined ||
      green === undefined ||
      implementation === undefined ||
      red >= implementation ||
      implementation >= green
    )
      issues.push('TDD 要求红灯、实现和绿灯三个独立步骤。请补齐或同时取消红灯和绿灯。');
  }
  if (new Set(steps.map((s) => s.id)).size !== steps.length)
    issues.push('检测到重复步骤，请重新打开模板。');
  const final = previewPractice({ ...scene, steps }, options, '', false, false);
  issues.push(...final.issues);
  return {
    detail,
    issues,
    change: final.change,
    inserted,
    selected,
    missing: detail.filter((item) => item.missing).length,
  };
}
