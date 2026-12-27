import { createHash } from 'node:crypto';
import { capabilitySchema, type Capability } from '@nova-cbb/harness-contracts';

/** 随 Hub 与桌面共享引擎交付的纯文本实践。发布新正文时一起升级版本。 */
export const practiceSource = 'nova-bundled-practices';
const version = '1.0.0';

const skills = [
  [
    'nova-aidd',
    'AI 交付协调',
    'Nova',
    '开始前确认目标、项目、环境、权限、验收人和验收条件。仅引用本步骤需要的 Wiki、Jira、系统画像及接口片段，区分事实、假设和待确认项。不要把令牌、用户数据或整份文档复制到会话。步骤之间传递变更位置、验收表、验证结果及未决问题。跳过的检查必须说明原因。缺少关键前提时停止依赖的工作，交由负责人决定。禁止自行审批、合并、发布或扩大权限。',
  ],
  [
    'nova-discovery',
    '需求澄清与方案选择',
    'Superpowers · brainstorming',
    '从业务目标和现有系统入口出发，列出参与者、权限、成功路径、异常路径、约束和明确不做的范围。比较至少两种可行实现的迁移成本和回退代价，给出推荐及理由。优先澄清会改变数据、接口或权限的关键问题。以可验证的用户行为和非功能指标作为交接依据。在方案得到确认前不实施。',
  ],
  [
    'nova-sdd',
    '变更规格和差异审查',
    'OpenSpec',
    '先读项目 openspec/config.yaml、现有 specs 与进行中的 changes，确认本次变更边界。按仓库规范维护 openspec/changes/<change>/proposal.md、design.md、tasks.md 和 specs/<capability>/spec.md。对新增、修改或删除的行为分别给出增量要求。每个验收例使用 #### Scenario: 标题，列出 WHEN 与 THEN，覆盖正常、权限不足、并发与重复请求。把场景映射到测试名。工具和权限允许时执行 openspec validate <change> --strict，记录实际输出和版本。未执行校验时明确标为待验证。通过人工验收后才可按授权同步或归档。',
  ],
  [
    'nova-plan',
    '实现计划与任务拆分',
    'Superpowers · writing-plans',
    '将已确认的验收例拆为可独立验证的小任务。每项列出涉及文件、接口、预期失败测试、最小实现、复测命令、依赖和回退方式。区分可并行工作与必须先后执行的变更；共享文件需要单独协调。复用仓库现有工具，禁止擅自替换技术栈或扩充依赖。给下游明确任务顺序与完成条件。',
  ],
  [
    'nova-debug',
    '缺陷复现与根因定位',
    'Superpowers · systematic-debugging',
    '用最小输入稳定复现，核实版本、环境、请求与实际结果，保留脱敏日志。在客户端、接口、持久化各层核对输入输出，定位首次偏离预期的环节。每次只验证一个可证伪假设，记录对照证据。没有根因和可复现用例前不要批量改动。将失败样例、根因和回归范围交给实现步骤。',
  ],
  [
    'nova-tdd',
    '红灯、绿灯与重构',
    'Superpowers · test-driven-development',
    '服从当前步骤的边界。红灯阶段只补最小可执行回归测试，实际运行并确认由于目标行为缺失而失败。编译、网络、环境错误或意外通过都不能作为红灯。记录失败断言、用例名、提交与作业。实现阶段保留失败用例，只做使该用例通过的最小修改。绿灯阶段以相同任务和同名用例复跑，再重构并回归相邻路径，不能通过放宽断言或跳过用例制造通过。输出前后结果、变更、剩余风险。需 GitLab 证据时保留同名 requiredJobs 作业、JUnit、MR 当前提交与流水线标识；没有就标为待补。',
  ],
  [
    'nova-verify',
    '交付前复核',
    'Superpowers · verification-before-completion',
    '对每项验收要求写出可推翻完成结论的检查，在当前提交、正确项目与授权环境执行。检查退出码、实际测试数量、失败及跳过项，区分当前证据与历史结果。将需求、场景、用例、提交、作业和产物链接逐项对齐。缺少验证时给出待复核清单，禁止代替审批人作出通过结论。',
  ],
  [
    'nova-eng-review',
    '工程方案评审',
    'gstack · plan-eng-review',
    '在实现前核查调用链、数据流、并发一致性、幂等、权限、可观测性和兼容性。核对变更对旧客户端、数据库迁移和依赖服务的影响。列出关键失败模式、降级方案、测试矩阵与回滚触发条件。标明阻塞决策、责任人和可推迟项。只评审，不实施或修改审批状态。',
  ],
  [
    'nova-design-review',
    '交互方案评审',
    'gstack · plan-design-review',
    '从用户入口到任务完成走查信息架构、可发现性和操作反馈。结合企业组件库、设计令牌和业务权限，逐项检查加载、空白、异常、重复提交、撤销、键盘焦点、窄屏与减少动画。给出问题位置、业务影响、可操作建议和验收方式。区分设计预测与实际测量。',
  ],
  [
    'nova-review',
    '合并请求独立评审',
    'gstack · review',
    '只读检查 MR 的基线与当前提交差异，对照规格、接口契约和调用方。优先查会导致数据错乱、权限扩大、事务不一致、并发失败或回滚困难的变更。注明文件位置、触发条件、影响和复验步骤，核对新增回归测试能否覆盖。按严重度给出阻塞项和建议，未发现时列出未验证范围。禁止修改、批准或合并代码。',
  ],
  [
    'nova-qa',
    '真实浏览器回归',
    'gstack · qa-only',
    '使用已授权的 Playwright、gstack browse 或项目浏览器工具，在指定测试环境从实际入口复验，不接管私人浏览器或读取无关登录态。先准备隔离测试数据，再逐个核对主路径、权限边界、重复操作、网络失败、键盘操作和窄屏。交叉检查页面状态、脱敏接口响应和业务结果。记录步骤、预期、实际、截图或追踪文件及环境。缺少浏览器或账号时标记阻塞，不将推断写成通过。仅测试与报告，不改代码或生产数据。',
  ],
] as const;

/** @returns 与桌面安装器使用完全相同的离线目录，正文不从网络获取。 */
export function bundledPractices(): Array<{ capability: Capability; body: string }> {
  return skills.map(([id, name, method, instructions]) => {
    const body = [
      '---',
      'name: ' + id,
      'description: ' + name + '（' + method + '）',
      '---',
      '',
      '# ' + name,
      '',
      '工作方法：' + method,
      '',
      instructions,
      '',
    ].join('\n');
    const manifestChecksum = createHash('sha256').update(body).digest('hex');
    const capability = capabilitySchema.parse({
      id,
      type: 'skill',
      name: id,
      displayName: name,
      description: method + ' · ' + name,
      riskLevel: 'medium',
      tags: ['nova', 'delivery', method.split(' ')[0]],
      categories: ['development'],
      source: { sourceId: practiceSource, kind: 'local', locator: 'nova-practice:' + id },
      sourceMetadata: { method },
      versions: [
        {
          version,
          recommended: true,
          manifestChecksum,
          runtimeBindings: { 'deepseek-harness': { type: 'skill' } },
        },
      ],
    });
    return { capability, body };
  });
}
