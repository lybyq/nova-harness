# 岗位内容规范与完整工作示例

> 本文样例面向 T01～T10 的实现和测试，不是当前 Hub 已接受的文档。角色、能力、检查器 ID 均须在内网映射并发布，不能直接复制后声称可运行。

## 1. 收集材料后，分别放在哪里

| 采集内容 | 实际交付位置 | 不应做的事 |
| --- | --- | --- |
| 岗位责任与不可做的事 | Role 描述＋入口 Skill 简短规则 | 用职位名代替完整方法 |
| 工作步骤、判断分支、追问顺序 | Skill 及 references | 把密码／生产地址硬写进 Skill |
| PRD、ADR、测试和交接格式 | templates | 每次任由模型另造格式 |
| 项目知识、API、模块结构 | 项目仓库／Wiki，通过 contextRefs 获取 | 把项目全文复制到所有岗位 |
| 工单、需求 revision、模块 | 动态输入表单 | 要员工改 YAML 才能开始 |
| 负责人、依赖、交接成果 | TeamWorkflow | 只在 prompt 里写“你们协作一下” |
| 强制权限与结果验证 | 企业 Host、原生工具权限、CI | 只在 Skill 中写“严禁”就当成已限制 |

## 2. 可直接发给岗位同事的采集表

每个场景单独一份，建议拿最近做过的一次真实工作填写：

```text
岗位：
场景名称：
真实案例编号（脱敏）：
开始工作时收到哪些材料：
缺哪些材料一定要追问：
第一步/第二步/...：每步做什么、读哪个系统、何时可以跳过：
常见异常：需求不清/账号无权限/系统不可用/中途变更时怎么办：
交付物：文件或系统记录的真实样例：
下游接收人：收到哪些内容才能开始：
验收标准：必须满足什么；谁确认；哪些能跑程序检查：
禁止动作：例如直接改生产/绕过权限/自动发布：
好案例：至少一份：
坏案例：至少一份，说明为什么不能接受：
当前人工耗时与最耗时环节：
```

由维护者把同事描述转为 Skill、模板与定义，不让所有岗位同事承担协议设计工作。

## 3. 九类岗位建议先沉淀的作业

| 岗位 | 默认作业场景 | 核心输出 | 验收重点 |
| --- | --- | --- | --- |
| 产品 | 需求澄清、存量需求变更、AC 编写 | spec、AC、未决问题、影响范围 | 目标清楚、可验收，不编造业务结论 |
| UI／UE | 交互设计、存量页面走查、设计交付 | 状态清单、交互说明、设计资源、问题列表 | 异常/空态/权限态齐全，符合内部设计规范 |
| 前端 | Vue／Nuxt 页面开发、组件变更、缺陷定位 | diff、组件测试、截图、联调记录 | 类型/交互/可访问性/异常处理，禁止前端存密钥 |
| 大前端 | Node BFF、Nuxt SSR、AI 流式交互 | API、SSR/BFF 实现、流式异常测试 | 服务端密钥隔离、中止/超时/重试、接口安全 |
| 后端 Java／Python | 接口开发、数据变更、异步任务、性能问题 | API、实现、迁移与回退、测试 | 权限/事务/并发/幂等，语言对应的真实工程约束 |
| 测试 | 用例设计、回归执行、缺陷复现/复测 | AC→用例映射、执行报告、缺陷证据 | 真实执行，报告与当前版本对应 |
| 架构 | 存量影响分析、方案评审、技术决策 | ADR、模块影响、接口边界、风险 | 不为小需求重构全项目，复用既有系统 |
| 运维 | 发布准备、巡检、故障定位 | 核对单、监控证据、回退计划 | 环境与权限明确，发布动作单独授权 |
| 项目交付统筹 | 拆任务、跟阻塞、交付核验 | 负责人/依赖、风险、交付回执 | 证据齐全，未验项不伪装为完成 |

公共编码／Git／安全等技能可复用；入口 Skill 只描述本场景的工作方法并引用公共规范。角色不是“装十个通用 Skill 就等于公司岗位”。

## 4. 企业内容仓库结构

以下是**建议内容目录**，由内网 T10 生成，按当前 GitLab 导入与技能安装协议适配：

```text
company-agent-workflows/
  definitions/work-contracts/       # RoleWorkContract 文档
  definitions/team-workflows/       # TeamWorkflow 文档
  skills/product-requirement/SKILL.md
  skills/backend-feature/SKILL.md
  skills/frontend-feature/SKILL.md
  skills/qa-regression/SKILL.md
  references/company-rules.md
  references/project-context-guide.md
  templates/spec.md
  templates/api.md
  templates/handoff.md
  templates/acceptance.md
  examples/good/
  examples/bad/
  evaluations/cases.yaml
```

实际制品布局必须匹配当前 Skill Provider 支持的结构；入口路径以安装归档内部路径为准。可按岗位拆多个资源包，也可同一 GitLab 仓库分包发布。**不因多个 Skill 放一起就把它叫 DSH Plugin。**

Skill 是指令与参考材料；DSH Plugin 是运行扩展代码；Bundle／Profile 是组合交付。这些保持现有 DSH 含义，不再造一套插件协议。纯岗位内容优先 Skill，只有新增工具、检查器、UI 或 Provider 才需要企业／DSH 插件。

## 5. 入口 Skill 的内容模板

下面是将来放入 SKILL.md 的内容示例，不是本实施包里已安装的技能：

```markdown
---
name: company-frontend-feature
description: 在既有前端工程内，按照已确认需求和接口完成增量功能、测试与交接；不替代产品确认和发布授权。
---

# 前端存量功能开发

## 输入
读取本次作业上下文中的需求 revision、目标模块、已验收 spec/API 和项目规范。
缺少必需输入先提交 blocker；不得把猜测当成已确认需求。

## 操作
1. 找现有相似实现、路由和组件，识别本次最小影响范围。
2. 将 AC 映射为组件/接口/交互测试，先复现问题或构造失败测试。
3. 保持项目技术栈，不顺便更换状态库、目录架构或接口客户端。
4. 实现成功/加载/失败/空态/权限态，处理并发点击和取消。
5. 使用获准检查入口运行相关测试，记录实际结果。
6. 按交接模板提交实现差异、截图、测试回执和未验事项。

## 异常与边界
接口合同不一致时提出差异，不自行修改已确认业务含义。
禁止把 Secret 写入客户端源码、日志或产物。
不得自动推送、发布或修改生产数据。

## 输出
通过本次 work submit 工具提交；没有真实报告不能声称测试通过。
引用 templates/handoff.md；复杂 Nuxt/SSR/AI 场景按需读对应 references。
```

模板里的步骤是工作方法，不是运行时强制限制。真正的权限和 accepted 状态由 Host 控制。

## 6. 定义样例的引用准备

为了使后面的四岗位样例可解析，T10 必须准备并验证下面映射：

| 示例引用 | 必须在内网存在 | 处理方式 |
| --- | --- | --- |
| product／backend／frontend／qa @1.1.0 | 精确发布的 RoleProfile | 版本只是示例；按内网实际发布版本统一替换 |
| company-product-workflow @1.0.0 | Skill 能力及确定安装入口 | 加入 product 对应 RoleProfile 后发布新版本 |
| company-backend-workflow @1.0.0 | 同上 | 加入 backend |
| company-frontend-workflow @1.0.0 | 同上 | 加入 frontend |
| company-qa-workflow @1.0.0 | 同上 | 加入 qa |
| required-artifacts | Host 内置检查器 | 验证必需文件和格式，不读取任何 Secret |
| backend-tests／frontend-tests／integration-tests | 当前项目认可的检查任务 | 维护者映射到真实命令、环境和权限；不是随文档执行的 Shell |
| project-guidelines | 项目上下文别名 | 由当前项目配置选择，读取失败必须提示 |

不要误把 `@nova-cbb/jira-mcp` npm 包名当作 Hub capabilityId。实际已有 MCP 继续通过现有安装与个人配置提供，不在这些作业里重复定义 env。

## 7. 完整的四个作业定义样例

以下一个 YAML 代码块包含四份文档。示例输入统一为 issueKey、changeId、module，便于明确绑定；真实岗位可以有自己的不同输入。

```yaml
apiVersion: harness.nova/v2
kind: RoleWorkContract
metadata:
  id: product-clarify-feature
  displayName: 澄清存量功能需求
  description: 明确范围、AC 和未决问题，不代替业务负责人确认。
  version: 1.0.0
roleRef: { id: product, version: 1.1.0 }
entrySkill:
  capabilityRef: { id: company-product-workflow, version: 1.0.0 }
  path: skills/product-requirement/SKILL.md
inputs:
  - { key: issueKey, label: 工单号, description: 已有需求工单, type: string, required: true }
  - { key: changeId, label: 变更编号, description: 本次规格标识, type: string, required: true }
  - { key: module, label: 目标模块, description: 本次业务模块, type: string, required: true }
contextRefs: [project-guidelines]
outputs:
  - { id: spec, label: 需求规格, kind: file, required: true, description: 含范围和 AC }
  - { id: questions, label: 未决事项, kind: file, required: true, description: 没有也明确写无 }
validators:
  - { id: artifacts, checkRef: required-artifacts, required: true, outputRefs: [spec, questions], timeoutMs: 10000 }
review: { mode: initiator }
limits: { maxAttempts: 3, maxSteps: 30 }
---
apiVersion: harness.nova/v2
kind: RoleWorkContract
metadata:
  id: backend-implement-feature
  displayName: 实现后端增量功能
  description: 基于已确认规格实现 API、权限和必要测试。
  version: 1.0.0
roleRef: { id: backend, version: 1.1.0 }
entrySkill:
  capabilityRef: { id: company-backend-workflow, version: 1.0.0 }
  path: skills/backend-feature/SKILL.md
inputs:
  - { key: issueKey, label: 工单号, description: 已有需求工单, type: string, required: true }
  - { key: changeId, label: 变更编号, description: 本次规格标识, type: string, required: true }
  - { key: module, label: 目标模块, description: 本次业务模块, type: string, required: true }
contextRefs: [project-guidelines, spec]
outputs:
  - { id: api, label: API 说明, kind: file, required: true, description: 接口和权限及异常约定 }
  - { id: implementation, label: 实现差异, kind: git-diff, required: true, description: 与本次基线相关的代码变更 }
  - { id: tests, label: 后端测试, kind: test-report, required: true, description: 当前实现的真实执行证据 }
validators:
  - { id: artifacts, checkRef: required-artifacts, required: true, outputRefs: [api, implementation, tests], timeoutMs: 10000 }
  - { id: backend-check, checkRef: backend-tests, required: true, outputRefs: [implementation, tests], timeoutMs: 120000 }
review: { mode: none }
limits: { maxAttempts: 3, maxSteps: 80 }
---
apiVersion: harness.nova/v2
kind: RoleWorkContract
metadata:
  id: frontend-implement-feature
  displayName: 实现前端增量功能
  description: 复用现有页面和组件，实现各交互状态并完成联调测试。
  version: 1.0.0
roleRef: { id: frontend, version: 1.1.0 }
entrySkill:
  capabilityRef: { id: company-frontend-workflow, version: 1.0.0 }
  path: skills/frontend-feature/SKILL.md
inputs:
  - { key: issueKey, label: 工单号, description: 已有需求工单, type: string, required: true }
  - { key: changeId, label: 变更编号, description: 本次规格标识, type: string, required: true }
  - { key: module, label: 目标模块, description: 本次业务模块, type: string, required: true }
contextRefs: [project-guidelines, spec, api]
outputs:
  - { id: implementation, label: 实现差异, kind: git-diff, required: true, description: 本次前端代码变更 }
  - { id: tests, label: 前端测试, kind: test-report, required: true, description: 类型和交互等真实执行证据 }
  - { id: handoff, label: 联调交接, kind: file, required: true, description: 页面与截图及剩余风险 }
validators:
  - { id: artifacts, checkRef: required-artifacts, required: true, outputRefs: [implementation, tests, handoff], timeoutMs: 10000 }
  - { id: frontend-check, checkRef: frontend-tests, required: true, outputRefs: [implementation, tests], timeoutMs: 120000 }
review: { mode: none }
limits: { maxAttempts: 3, maxSteps: 80 }
---
apiVersion: harness.nova/v2
kind: RoleWorkContract
metadata:
  id: qa-regress-feature
  displayName: 回归验收增量功能
  description: 在当前集成代码上验证 AC、异常、权限和回归影响。
  version: 1.0.0
roleRef: { id: qa, version: 1.1.0 }
entrySkill:
  capabilityRef: { id: company-qa-workflow, version: 1.0.0 }
  path: skills/qa-regression/SKILL.md
inputs:
  - { key: issueKey, label: 工单号, description: 已有需求工单, type: string, required: true }
  - { key: changeId, label: 变更编号, description: 本次规格标识, type: string, required: true }
  - { key: module, label: 目标模块, description: 本次业务模块, type: string, required: true }
contextRefs: [project-guidelines, spec, api, backend-implementation, frontend-implementation]
outputs:
  - { id: report, label: 验收报告, kind: test-report, required: true, description: 每条 AC 的执行与复测结果 }
  - { id: open-items, label: 未验事项, kind: file, required: true, description: 缺陷与未验证内容 }
validators:
  - { id: artifacts, checkRef: required-artifacts, required: true, outputRefs: [report, open-items], timeoutMs: 10000 }
  - { id: regression, checkRef: integration-tests, required: true, outputRefs: [report], timeoutMs: 120000 }
review: { mode: initiator }
limits: { maxAttempts: 3, maxSteps: 60 }
```

超时和步骤值只是样例，真正部署受 Config 上限控制。`review:none` 只免去业务人工确认，不免除测试、原生权限、模型调用授权或生产变更确认。

## 8. 与上面严格对应的团队样例

这个模板按清晰依赖串行展开，便于验证闭环；之后可以根据明确 API 合同把前后端实施拆成可并行节点。不要为了演示多 Agent，故意让尚无合同的任务抢跑。

```yaml
apiVersion: harness.nova/v2
kind: TeamWorkflow
metadata:
  id: existing-feature-delivery
  displayName: 存量功能交付团队
  description: 需求确认、后端、前端、回归与最终交付，不自动发布生产。
  version: 1.0.0
inputs:
  - { key: issueKey, label: 工单号, description: 已有需求工单, type: string, required: true }
  - { key: changeId, label: 变更编号, description: 本次规格标识, type: string, required: true }
  - { key: module, label: 目标模块, description: 本次业务模块, type: string, required: true }
members:
  - { instanceId: product-main, displayName: 需求负责人, roleRef: { id: product, version: 1.1.0 }, worktree: false }
  - { instanceId: backend-main, displayName: 后端实施, roleRef: { id: backend, version: 1.1.0 }, worktree: false }
  - { instanceId: frontend-main, displayName: 前端实施, roleRef: { id: frontend, version: 1.1.0 }, worktree: false }
  - { instanceId: qa-main, displayName: 回归测试, roleRef: { id: qa, version: 1.1.0 }, worktree: false }
tasks:
  - id: clarify
    title: 澄清需求和验收标准
    assignee: product-main
    workRef: { id: product-clarify-feature, version: 1.0.0 }
    dependsOn: []
    inputBindings:
      issueKey: { from: workflow-input, key: issueKey }
      changeId: { from: workflow-input, key: changeId }
      module: { from: workflow-input, key: module }
    artifactInputs: []
    writeScopes: [specs/changes/]
  - id: backend
    title: 实现后端接口与测试
    assignee: backend-main
    workRef: { id: backend-implement-feature, version: 1.0.0 }
    dependsOn: [clarify]
    inputBindings:
      issueKey: { from: workflow-input, key: issueKey }
      changeId: { from: workflow-input, key: changeId }
      module: { from: workflow-input, key: module }
    artifactInputs:
      - { fromTask: clarify, outputId: spec, as: spec }
    writeScopes: [server/, docs/api/]
  - id: frontend
    title: 实现前端交互和联调
    assignee: frontend-main
    workRef: { id: frontend-implement-feature, version: 1.0.0 }
    dependsOn: [clarify, backend]
    inputBindings:
      issueKey: { from: workflow-input, key: issueKey }
      changeId: { from: workflow-input, key: changeId }
      module: { from: workflow-input, key: module }
    artifactInputs:
      - { fromTask: clarify, outputId: spec, as: spec }
      - { fromTask: backend, outputId: api, as: api }
    writeScopes: [web/]
  - id: regression
    title: 回归验证与交付核验
    assignee: qa-main
    workRef: { id: qa-regress-feature, version: 1.0.0 }
    dependsOn: [clarify, backend, frontend]
    inputBindings:
      issueKey: { from: workflow-input, key: issueKey }
      changeId: { from: workflow-input, key: changeId }
      module: { from: workflow-input, key: module }
    artifactInputs:
      - { fromTask: clarify, outputId: spec, as: spec }
      - { fromTask: backend, outputId: api, as: api }
      - { fromTask: backend, outputId: implementation, as: backend-implementation }
      - { fromTask: frontend, outputId: implementation, as: frontend-implementation }
    writeScopes: [tests/, test-cases/]
limits: { maxParallelMembers: 2, maxAttemptsPerTask: 3 }
finalReview: { mode: initiator }
```

server／web／tests 是示例目录，必须按真实项目更改。该样例成员共享获准工作区，依赖串行，避免隐式 worktree 合并。若切换 worktree=true，必须在回归前增加显式审阅合并／集成步骤，并确认测试访问的是集成后的版本。

## 9. 员工实际点击流程

以“工单系统增加批量指派和审计”为例：

1. 员工打开当前项目，在角色区域选择“存量功能交付”，而不是自己挑四十个 Skill。
2. 输入工单号、变更编号和模块，选择已有需求材料；系统定位当前项目规范。
3. 预览发现 Jira 未配置，点击“配置 Jira”，复用已有动态参数表单；Token 存个人空间。
4. 返回预览，看到四个岗位、交接成果、检查和生产不自动发布的说明，明确点击开始。
5. 产品提出三个待确认问题，工作暂停等待材料；员工补充后生成新输入 revision。
6. 产品提交 spec，员工确认当前 spec；后端此时才能开始。
7. 后端测试失败，保留报告并返工；前端仍等待，不因后端说“写完了”就启动。
8. 前后端完成后测试在当前集成基线上回归；发现越权问题则对应节点返工。
9. 验收报告和未验项到达员工，员工决定是否接受当前提交；未验的生产环境不被显示成已验证。
10. 最终结果页列出 spec、代码差异、测试回执和交付说明。推送／部署如果需要，另行授权，不混在“完成”按钮里。

## 10. SDD＋TDD 产物模板

### spec 最少包含

变更编号／revision、背景目标、范围与不做的事、AC 编号、界面／API／数据变化、权限和异常场景、依赖和风险、未决问题、确认记录。

### test-cases 最少包含

用例 ID、对应 AC、前置数据、步骤、预期结果、执行环境／代码指纹、实际结果、报告引用、缺陷与复测。

### handoff 最少包含

本次任务／attempt、已使用的输入版本、产物清单和 hash、执行过的检查、失败或未验证项、下游需要知道的约定、下一步操作与禁止动作。

已用 OpenSpec／Spec Kit 的业务项目适配其现有目录和状态，不强迫再复制一套相同 spec。业务规格状态、Run 执行状态和任务验收状态分别存，不能一个 status 同时代表三者。

## 11. 内容发布与迭代闭环

1. 收集真实材料并脱敏，生成 Skill／模板／好坏案例。
2. 本地验证入口文件、引用、外部依赖和禁止内容。
3. 将内容发布到已配置 GitLab；由现有 Hub 来源导入成确定版本能力。
4. 如增加入口 Skill，更新所关联角色的能力集合并发布新角色版本。
5. 发布 RoleWorkContract 的新版本，再发布引用它的 TeamWorkflow 新版本；原版本保留。
6. 用固定案例运行，比较首次验收通过率、返工原因和人工耗时。
7. 发现问题修改工作方法／模板／检查器，形成新版本；不覆盖正在运行任务的规范。

Agent 可以帮助生成和修改材料，但发布是独立的明确用户动作。现有发布入口关闭时只能生成待发布包，不绕过它直接 git push／npm publish。

## 12. 每份内容必须有好坏案例

| 场景 | 好案例 | 必须拒绝的坏案例 |
| --- | --- | --- |
| 需求澄清 | 有范围、AC、未决事项和确认 | 把猜测写成领导已确认 |
| 后端实施 | 权限／事务测试对应当前代码 | 只提供 happy path 和口头“通过” |
| 前端实施 | 异常／加载／权限态齐全，真实测试 | 硬编码成功、把 Token 写到浏览器 |
| 回归 | 用例对应 AC、报告有当前 fingerprint | 使用昨天旧 commit 的全绿报告 |
| 交付 | 未验事项明确，产物可访问 | 多个 Agent 都 idle 就认定项目完成 |

这些案例同时进入内容评估和 Host 验证测试，避免工作方法只写在文档里、不参与实际放行。
