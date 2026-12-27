import type {
  Capability,
  RoleProfile,
  WorkDesign,
  WorkDesignPreview,
  WorkDesignRole,
  WorkPlan,
  WorkPlanNode,
} from '@nova-cbb/harness-contracts';
import { flattenRole, resolveCapabilities } from '@nova-cbb/harness-core';
import { checksumOf, HarnessError } from '@nova-cbb/harness-shared';

/** 读取同一事务快照中的发布版本，编译不调用模型、不执行任何工具。 */
export interface DesignSources {
  roles: Map<string, RoleProfile>;
  catalog: Map<string, Capability>;
  scenarios: Map<string, { document: WorkDesign; plan: WorkPlan }>;
}

type Scenario = Extract<WorkDesign, { kind: 'scenario' }>;
type Team = Extract<WorkDesign, { kind: 'team' }>;

function reject(message: string): never {
  throw new HarnessError({ code: 'CONFIG_INVALID', message });
}

function ensureUnique(ids: string[], label: string) {
  const repeated = ids.find((value, i) => ids.indexOf(value) !== i);
  if (repeated) reject(`${label}中重复引用了 ${repeated}`);
}

function roleFor(id: string, sources: DesignSources) {
  const role = sources.roles.get(id);
  if (!role) reject(`角色 ${id} 尚未发布或已停用`);
  const inherited = new Map([[id, role]]);
  const merged = flattenRole(role, {
    get(key) {
      const parent = sources.roles.get(key);
      if (parent) inherited.set(key, parent);
      return parent;
    },
  });
  return { merged, inherited: [...inherited.values()] };
}

/** 列出可直接装配的角色能力。传递依赖需要另行显式授权才可成为可选动作。 */
export function describeRole(id: string, sources: DesignSources): WorkDesignRole {
  const { merged } = roleFor(id, sources);
  const seen = new Set<string>();
  const capabilities: WorkDesignRole['capabilities'] = [];
  for (const level of ['required', 'recommended', 'optional'] as const) {
    for (const item of merged[level]) {
      if (seen.has(item.id)) continue;
      const capability = sources.catalog.get(item.id);
      if (!capability) continue;
      try {
        const result = resolveCapabilities(
          { ...merged, required: [item], recommended: [], optional: [] },
          sources.catalog,
        );
        const version = result.capabilities.find((c) => c.id === item.id)?.version;
        if (
          version &&
          capability.versions.some(
            (v) => v.version === version && v.runtimeBindings[merged.runtimeId],
          )
        ) {
          capabilities.push({
            id: item.id,
            type: capability.type,
            displayName: capability.displayName,
            level,
            version,
          });
          seen.add(item.id);
        }
      } catch (error) {
        if (!(error instanceof HarnessError)) throw error;
        if (level === 'required') throw error;
      }
    }
  }
  return { roleId: id, roleVersion: merged.version, capabilities, denied: merged.denied };
}

function scenarioNode(scene: Scenario, sources: DesignSources, warnings: Set<string>) {
  if (scene.maxTurns < scene.steps.length) reject('最大轮次不足以覆盖全部执行步骤');
  for (const step of scene.steps)
    if (step.workspaceWrite)
      warnings.add('「' + step.name + '」申请工作区编辑权限，请确认项目和阶段授权');
  const { id, version, name, description, triggers, exclusions, kind, ...fields } = scene;
  const { merged, inherited } = roleFor(scene.roleId, sources);
  ensureUnique(
    scene.steps.map((step) => step.id),
    '步骤',
  );
  ensureUnique(scene.practices, '研发实践');
  const allowed = new Set(
    [...merged.required, ...merged.recommended, ...merged.optional].map((item) => item.id),
  );
  const used = new Set([scene.entrySkill]);
  if (!allowed.has(scene.entrySkill))
    reject(`入口技能 ${scene.entrySkill} 不在角色 ${scene.roleId} 的许可范围内`);
  if (sources.catalog.get(scene.entrySkill)?.type !== 'skill')
    reject(`入口 ${scene.entrySkill} 必须是已登记的 Skill`);
  for (const step of scene.steps) {
    ensureUnique(step.capabilityIds, `步骤「${step.name}」`);
    if (step.kind === 'tool' && step.capabilityIds.length === 0)
      reject(`工具步骤「${step.name}」需要至少一个已授权能力`);
    for (const key of step.capabilityIds) {
      if (!allowed.has(key)) reject(`步骤「${step.name}」无权调用 ${key}，请检查角色与禁止清单`);
      if (!['skill', 'mcp', 'plugin'].includes(sources.catalog.get(key)?.type ?? ''))
        warnings.add(
          '「' +
            step.name +
            '」中 ' +
            key +
            ' 可随角色装配，但在受管桌面不能作为独立工具，需要改为可调用动作',
        );
      used.add(key);
    }
  }
  const includeOptional = merged.optional
    .filter((item) => used.has(item.id))
    .map((item) => item.id);
  const result = resolveCapabilities(merged, sources.catalog, { includeOptional });
  for (const warning of result.warnings) warnings.add(warning);
  const locks: string[] = [];
  const capabilities = result.capabilities.map((item) => {
    const capability = sources.catalog.get(item.id);
    const exact = capability?.versions.find((candidate) => candidate.version === item.version);
    if (!capability || !exact || !exact.runtimeBindings[merged.runtimeId]) {
      reject(
        `能力 ${item.id}@${item.version} 不支持运行时 ${merged.runtimeId}，请补充绑定或调整角色`,
      );
    }
    if (capability.riskLevel === 'critical' || capability.riskLevel === 'high') {
      warnings.add(`高风险能力 ${item.id} 需在执行前确认资源权限和操作范围`);
    }
    locks.push(
      checksumOf({ id: item.id, type: capability.type, riskLevel: capability.riskLevel, exact }),
    );
    return { id: item.id, type: capability.type, version: item.version };
  });
  for (const key of used)
    if (!capabilities.some((c) => c.id === key)) reject(`未解析到已授权能力 ${key}`);
  const node: WorkPlanNode = {
    ...fields,
    id,
    name,
    scenarioId: id,
    scenarioVersion: version,
    roleVersion: merged.version,
    dependsOn: [],
    capabilities,
  };
  const plan = { id, kind, name, description, version, triggers, exclusions, nodes: [node] };
  return { ...plan, checksum: checksumOf({ plan, locks, roles: inherited }) };
}

function ordered(team: Team) {
  ensureUnique(
    team.nodes.map((n) => n.id),
    '团队节点',
  );
  const nodes = new Map(team.nodes.map((n) => [n.id, n]));
  const pending = new Set<string>();
  const seen = new Set<string>();
  const result: Team['nodes'] = [];
  function visit(key: string) {
    if (seen.has(key)) return;
    if (pending.has(key)) reject(`团队存在循环依赖，请检查节点 ${key}`);
    const node = nodes.get(key);
    if (!node) reject(`上游节点 ${key} 不存在，请重新连线`);
    ensureUnique(node.dependsOn, `节点 ${node.id} 的上游`);
    pending.add(key);
    for (const parent of node.dependsOn) visit(parent);
    pending.delete(key);
    seen.add(key);
    result.push(node);
  }
  for (const node of team.nodes) visit(node.id);
  return result;
}

function teamPlan(team: Team, sources: DesignSources, warnings: Set<string>): WorkPlan {
  const locks = new Map<string, string>();
  const nodes = ordered(team).map((ref) => {
    const source = sources.scenarios.get(ref.scenarioId);
    if (!source || source.document.kind !== 'scenario') {
      reject(`节点 ${ref.id} 引用的场景 ${ref.scenarioId} 尚未发布`);
    }
    const { document, plan } = source;
    if (!locks.has(document.id)) {
      const expected = scenarioNode(document, sources, warnings);
      if (plan.checksum !== expected.checksum || checksumOf(plan) !== checksumOf(expected)) {
        reject(`「${document.name}」的角色或能力已发生变化，请先复核并重新发布场景`);
      }
      locks.set(document.id, plan.checksum);
    }
    return { ...plan.nodes[0]!, ...ref };
  });
  const payload = { ...team, nodes };
  return { ...payload, checksum: checksumOf({ plan: payload, locks: [...locks] }) };
}

/** 角色、入口、步骤、拓扑和版本约束的统一预检。 */
export function compileDesign(document: WorkDesign, sources: DesignSources): WorkDesignPreview {
  const warnings = new Set<string>();
  if (!document.triggers.length) warnings.add('未设置触发词，建议补充该方案适用的典型任务');
  if (!document.exclusions.length) warnings.add('建议提供排除词，帮助区分相似需求');
  try {
    ensureUnique(document.triggers, '触发词');
    ensureUnique(document.exclusions, '排除词');
    const overlap = document.triggers.find((word) => document.exclusions.includes(word));
    if (overlap) reject(`「${overlap}」同时用作触发和排除条件`);
    const plan =
      document.kind === 'scenario'
        ? scenarioNode(document, sources, warnings)
        : teamPlan(document, sources, warnings);
    if (JSON.stringify(plan).length > 1_000_000) reject('团队计划过大，请拆分交付范围');
    return { valid: true, issues: [], warnings: [...warnings], plan };
  } catch (error) {
    if (!(error instanceof HarnessError)) throw error;
    return { valid: false, issues: [error.message], warnings: [...warnings] };
  }
}
