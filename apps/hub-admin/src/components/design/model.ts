import type { RoleProfile, WorkDesign, WorkPlan, WorkDesignRow } from '@nova-cbb/harness-contracts';

export type Scenario = Extract<WorkDesign, { kind: 'scenario' }>;
export type Team = Extract<WorkDesign, { kind: 'team' }>;
export type Draft = RoleProfile | WorkDesign;
/** 与 SuperAgent 的关键词推荐保持一致，排除条件优先，同分不预选。 */
export function trialRoutes(plans: WorkPlan[], task: string) {
  const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
  const text = normalize(task);
  const includes = (word: string) => text.includes(normalize(word));
  const choices = plans
    .map((plan) => ({
      plan,
      reasons: [...new Set([...plan.triggers, plan.name].filter(includes))],
      excluded: plan.exclusions.filter(includes),
    }))
    .filter((c) => c.reasons.length || c.excluded.length)
    .sort(
      (a, b) =>
        Number(!!a.excluded.length) - Number(!!b.excluded.length) ||
        b.reasons.length - a.reasons.length ||
        a.plan.id.localeCompare(b.plan.id),
    );
  const hits = choices.filter((c) => !c.excluded.length);
  const winner =
    hits[0] && hits[0].reasons.length !== hits[1]?.reasons.length ? hits[0].plan : undefined;
  return { winner, choices, hits: hits.length, unmatched: plans.length - choices.length };
}
export type Tab = 'role' | 'scenario' | 'team';
export interface RoleRow {
  id: string;
  displayName: string;
  rowVersion: number;
  description: string;
  versions: { version: string; document: RoleProfile; checksum: string; published: boolean }[];
}
export interface Catalog {
  revision: string;
  plans: WorkPlan[];
  blocked?: Array<{ id: string; reason: string }>;
}
export interface Entry {
  id: string;
  name: string;
  version: string;
  revision: number;
  published: boolean;
  description: string;
  draft: Draft;
  previous: string | null;
}
export const titles = { role: '角色', scenario: '场景', team: '团队' };
export const categories = {
  skill: 'Skill',
  mcp: 'MCP',
  plugin: 'Plugin',
  hook: 'Hook',
  agent: 'Agent',
  policy: 'Policy',
  pack: 'Pack',
};
export function asEntry(row: WorkDesignRow): Entry {
  const { id, name, version, description } = row.document;
  return {
    id,
    name,
    version,
    description,
    draft: row.document,
    revision: row.revision,
    published: row.publishedVersion === version,
    previous: row.publishedVersion,
  };
}
export function asRole(row: RoleRow): Entry {
  const v = row.versions[0]!;
  return {
    id: row.id,
    name: v.document.metadata.displayName,
    version: v.version,
    description: v.document.metadata.description,
    draft: v.document,
    revision: row.rowVersion,
    published: v.published,
    previous: v.published ? v.version : null,
  };
}
export function copy<T>(doc: T): T {
  return JSON.parse(JSON.stringify(doc)) as T;
}
export function nextVersion(v: string) {
  return /^\d+\.\d+\.\d+$/.test(v)
    ? v.replace(/\d+$/, (num) => String(Number(num) + 1))
    : v + '-next';
}
export function uid(prefix: string) {
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return prefix + '-' + suffix;
}
export function freshRole(): RoleProfile {
  return {
    apiVersion: 'harness.nova/v1',
    kind: 'RoleProfile',
    metadata: { id: uid('role'), displayName: '', description: '', version: '1.0.0' },
    extends: [],
    runtime: { default: 'deepseek-harness' },
    capabilities: { required: [], recommended: [], optional: [], denied: [] },
    permissions: [],
    defaults: {},
  };
}
export function blankStep(): Scenario['steps'][number] {
  return {
    id: uid('step'),
    kind: 'reason',
    name: '',
    instructions: '',
    capabilityIds: [],
    output: '',
  };
}
export function freshDesign(kind: WorkDesign['kind'], roleId = ''): WorkDesign {
  const base = {
    id: uid(kind),
    name: '',
    version: '1.0.0',
    description: '',
    triggers: [],
    exclusions: [],
  };
  if (kind === 'team') return { ...base, kind, nodes: [] };
  return {
    ...base,
    kind,
    roleId,
    entrySkill: '',
    inputs: [],
    deliverable: '',
    reviewer: '业务负责人',
    steps: [],
    rules: [],
    practices: ['aidd'],
    maxTurns: 20,
    timeoutMinutes: 30,
    maxRetries: 1,
  };
}
const formats = {
  analysis: {
    name: '问题分析',
    description: '基于已授权的事实分析影响，给出依据和下一步建议。',
    triggers: ['分析原因', '影响范围'],
    exclusions: ['修改代码', '部署'],
    deliverable: '包含来源、结论和不确定项的分析报告',
    rules: ['只读分析，缺失信息请暂停并询问。', '关键结论标注来源。'],
    inputs: ['问题描述', '授权资料'],
    reviewer: '业务负责人',
  },
  nest: {
    name: 'NestJS 服务交付',
    description: '新建或增量开发后端服务，先确认业务范围，按项目约束选择依赖。',
    triggers: ['创建后端服务', '新增接口'],
    exclusions: ['仅分析', '只读审查'],
    deliverable: 'OpenSpec 变更、实现、测试与可复核的合并请求',
    rules: [
      '使用项目批准的 Node.js LTS、NestJS 与严格 TypeScript 组合。',
      '先检查锁文件与现有工程，新增依赖说明依据，数据库和模型按需选择。',
      '核对 NestJS 入口、有效编译配置、构建结果和同一提交的受保护 CI。',
    ],
    inputs: ['业务需求', '项目与基准提交', '验收例'],
    reviewer: '独立技术评审人',
  },
};
export function scenarioTemplate(key: keyof typeof formats, roleId: string): Scenario {
  const scene = freshDesign('scenario', roleId) as Scenario;
  const steps: Array<[string, string, string]> =
    key === 'nest'
      ? [
          [
            '明确验收范围',
            '按 OpenSpec 整理行为变化、异常路径和验收例。歧义未解决时暂停。',
            '已确认规格与验收例',
          ],
          ['验证预期失败', '先添加行为测试，确认由目标行为缺失造成失败。', '与规格对应的失败证据'],
          ['实现并回归', '遵守项目结构，最小实现，通过原测试并重构。', '增量提交及红绿测试结果'],
          [
            '独立核验',
            '核对同一提交的 verify-nest-service、编译、测试和受保护 CI，不接受自报成功。',
            '提交、流水线和待审清单',
          ],
        ]
      : [
          ['核实事实', '检查证据完整性，分开列出事实与假设。', '证据列表'],
          ['评估影响', '列出风险、替代方案和需人判断的问题。', '分析报告'],
        ];
  return {
    ...scene,
    ...copy(formats[key]),
    practices: key === 'nest' ? ['sdd', 'tdd', 'aidd'] : ['aidd'],
    steps: steps.map(([name, instructions, output], i) => ({
      ...blankStep(),
      name,
      instructions,
      output,
      kind: i === steps.length - 1 ? 'check' : 'reason',
    })),
  };
}
/** 以实际依赖构造并行层，循环或缺失引用永不自动跳过。 */
export function arrange(nodes: Team['nodes']) {
  const seen = new Set<string>(),
    layers: Team['nodes'][] = [];
  while (seen.size < nodes.length) {
    const layer = nodes.filter((n) => !seen.has(n.id) && n.dependsOn.every((x) => seen.has(x)));
    if (!layer.length) break;
    layers.push(layer);
    layer.forEach((n) => seen.add(n.id));
  }
  return { layers, pending: nodes.filter((n) => !seen.has(n.id)) };
}
export function problems(doc: Draft) {
  const meta = doc.kind === 'RoleProfile' ? doc.metadata : doc;
  const issues: string[] = [];
  if (!/^[a-z0-9][a-z0-9._-]{0,127}$/.test(meta.id))
    issues.push('标识须以小写字母或数字开头，只允许小写字母、数字、点、短横线及下划线。');
  if (!('displayName' in meta ? meta.displayName : meta.name).trim() || !meta.version.trim())
    issues.push('请填写名称和版本。');
  if (doc.kind === 'RoleProfile') {
    if (!doc.runtime.default.trim()) issues.push('请选择默认运行时。');
    if (doc.permissions.some((p) => !p.action.trim() || !p.resource.trim()))
      issues.push('请补全权限动作和资源。');
  } else if (doc.kind === 'scenario') {
    if (!doc.roleId || !doc.entrySkill) issues.push('请选择已发布角色及其启动 Skill。');
    if (!doc.deliverable.trim() || !doc.reviewer.trim()) issues.push('请补全交付物和审批职责。');
    if (!doc.steps.length) issues.push('至少添加一个步骤。');
    if (doc.maxTurns < doc.steps.length) issues.push('最大轮次须至少覆盖每个步骤一次。');
    if (doc.rules.some((line) => !line.trim())) issues.push('请补全或移除空白规则。');
    doc.steps.forEach((s, i) => {
      if (!s.name.trim() || !s.output.trim()) issues.push('第 ' + (i + 1) + ' 步缺少名称或输出。');
      if (s.kind === 'tool' && !s.capabilityIds.length)
        issues.push('第 ' + (i + 1) + ' 步需要选择工具能力。');
    });
    if (
      !Number.isInteger(doc.maxTurns) ||
      doc.maxTurns < 1 ||
      doc.maxTurns > 500 ||
      !Number.isInteger(doc.timeoutMinutes) ||
      doc.timeoutMinutes < 1 ||
      doc.timeoutMinutes > 1440 ||
      !Number.isInteger(doc.maxRetries) ||
      doc.maxRetries < 0 ||
      doc.maxRetries > 10
    )
      issues.push('请检查调用轮次、超时和重试上限。');
  } else {
    if (!doc.nodes.length) issues.push('请添加至少一个已发布场景。');
    if (doc.nodes.some((n) => !n.reviewer.trim())) issues.push('每个场景都需要审批职责。');
    if (arrange(doc.nodes).pending.length) issues.push('场景间存在循环依赖或缺失的上游。');
  }
  return issues;
}
