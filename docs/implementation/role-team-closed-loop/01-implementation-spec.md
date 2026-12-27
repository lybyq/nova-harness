# 实施主规格：在现有企业层补齐岗位和团队工作闭环

> 状态：待实施。新类型、路由、模块和配置均是本包确定的目标设计；出现路径不等于当前已有该文件。内网模型须先核对实际分支和 API。

## 1. 架构硬边界

### 1.1 明确不修改什么

Nova Agent 仓库中，`packages/**`、`vendor/**`、`native/**` 及官方 SDK／Session 格式全部列为本任务禁改范围。特别不修改 Agent Loop、官方任务状态枚举、Session 格式版本、官方团队内部字段、工具调度器和原生权限默认值。

允许调用官方公共服务和挂载现有包；允许修改企业组合配置以启用已存在的存储等能力。发现公共扩展点不够时，记录为阻塞，提出可行的企业层降级，不以“顺手适配”为由改核心。禁止导入官方包的 `src/`、`internal` 或未导出的路径解决问题。

Hub 仓库的 `packages/core` 是我们自己的能力解析库，可以增量扩展，**不要与 DSH 核心混淆**。

### 1.2 允许的修改范围

| 仓库 | 允许范围 | 作用 |
| --- | --- | --- |
| nova-harness | `packages/contracts`、`packages/core`、Hub API／Admin、Prisma 新增迁移、相关测试与文档 | 新作业／团队定义、解析、发布和管理 |
| Nova Agent | `apps/nova-enterprise/**` | Host 企业服务、运行状态、模型工具、UI、测试 |
| Nova Agent | 当前企业 profile／overlay、相关 resolver manifest、必要 package／tsconfig 引用 | 挂载现有官方包、更新企业包构建面，不更改官方默认组合 |
| 企业内容仓库 | 岗位 Skill、模板、示例、工作定义 | 公司实际方法和可复用材料 |

所有新增业务代码统一 TypeScript，新增接口和非显然逻辑有中文 JSDoc。UI 使用现有本地化字典和组件，不另建 UI 框架。既有构建脚本如需扩展可保留原文件格式，不把全仓 mjs 重构混入本任务。

### 1.3 复用而非重建

| 需求 | 使用现有能力 | 企业层增加什么 |
| --- | --- | --- |
| 模型执行与聊天 | 官方 Agent／Session | 组装当前作业输入，记录与 Run 的关联 |
| 工具调用 | 官方 Tools／MCP Client、现有 role-access | 作业负责人及结果提交约束 |
| 技能 | 现有 Runtime Provider／官方 Skill Provider | 选择和读取确定版本的岗位入口 Skill |
| 团队、消息、任务 CAS | 官方 agentTeams | 成员实例映射、企业验收和恢复协调 |
| 非会话状态 | 官方 storage／storage-domain＋已挂载后端 | 企业领域记录和明确迁移策略 |
| 文件交付 | 官方文件系统／已有 present 能力 | 文件摘要、来源版本、验收回执；不复制交付工具 |
| 用户确认 | 官方既有交互能力，或现有鉴权 Host UI | 带 Run／task／revision 的明确业务决定 |
| 安装、更新、配置 | 现有 Hub／共享安装引擎／生命周期 | 作业启动前确认本次必需能力是否就绪 |

官方 `dsh-workflow` 在本地文档中是前台脚本编排且没有运行恢复，不用它替换当前持久角色团队。团队继续以现有 agentTeams 为执行基础；单次临时脚本仍保持官方原用途。

## 2. 固定产品概念，避免员工学两套术语

1. **岗位 Role**：已有 RoleProfile，定义能力组合、继承和权限。
2. **岗位工作场景**：新增 RoleWorkContract，定义这个岗位如何完成某种工作。
3. **团队模板**：新增 TeamWorkflow，定义岗位成员、任务依赖和交接。
4. **本次工作**：本地 WorkflowRun，记录这一次执行的输入、成员、产物和状态。

用户侧仍保留项目、角色、AI Hub、聊天／任务四个核心概念。“场景”“本次工作”是角色和任务页面中的内容，不再增加一层底层平台概念导航。

角色多选仍是一个 Agent 的复合岗位；团队明确是多个子 Agent。Preset／Profile 继续准备运行环境，既不被角色替换，也不存业务任务进度。

## 3. 当前源码接入点

以下外网路径仅供定位；以内网实际路径为准。

### 3.1 Hub

- `packages/contracts/src/profile.ts`：保持旧 RoleProfile；旁边新增 `work-contract.ts`、`team-workflow.ts`、`work-resolution.ts`。
- `packages/contracts/src/index.ts`：导出新 Schema，不改变旧导出的含义。
- `packages/core/src/resolver.ts`、`profile-merge.ts`：复用能力／权限合并；新增 `work-resolver.ts` 协调确定版本的定义，不复制现有安装解析器。
- `apps/hub-api/src/roles/roles.service.ts`：新增精确版本读取方法，原有读取最新已发布版本行为不变。
- `apps/hub-api/src/app.module.ts`：注册新增 `WorkDefinitionsModule`，不拆现有服务。
- `apps/hub-admin/src/views/RolesView.vue`：增加“工作场景”入口，保留原编辑能力。
- `prisma/schema.prisma`：新增两张定义表；不加个人 Run 表，不改现有 Role／安装状态语义。

### 3.2 桌面企业插件

相对于 `apps/nova-enterprise/`：

| 文件／拟新增模块 | 具体职责 |
| --- | --- |
| `src/index.ts` | 仅组合新服务、Config 和已有鉴权连接路由；避免继续堆全部业务逻辑 |
| `src/roles.ts`、`role-runtime.ts` | 保留旧角色应用；新作业路径复用能力限制和官方会话，不绕过旧准入 |
| `src/role-access.ts` | 继续拥有能力范围控制；作业 Guard 独立模块，拒绝结果取并集 |
| `src/runtime-provider.ts`、`lifecycle.ts` | 复用安装／激活和 Skill 发现；新增受控的入口读取桥接，不引入下载旁路 |
| `src/work/definition-client.ts` | 获取、校验、缓存确定版本的作业与团队定义 |
| `src/work/run-store.ts` | 官方 storage-domain 的唯一企业运行数据访问层 |
| `src/work/coordinator.ts` | 唯一业务状态写入入口；只做有限生命周期编排，不处理模型回合 |
| `src/work/context.ts` | 组装与记录作业上下文和产物交接摘要 |
| `src/work/team-adapter.ts` | 官方团队操作、成员／任务映射、唤醒和修复 |
| `src/work/task-policy.ts` | 同步 Guard，基于已恢复状态做可执行授权判断 |
| `src/work/artifacts.ts`、`validators.ts` | 产物准入和获准检查执行；检查器注册／卸载有所有者 |
| `src/work/tools.ts`、`routes.ts` | 企业模型工具和 UI 请求，复用 coordinator，不各写一套状态机 |
| `src/work/reconcile.ts` | 副作用回执核对、恢复和部分失败修复 |
| `src/client/work/*` | 开始工作、输入、计划、进度、成果、确认和团队表单 |

模块名是建议物理拆分；若内网已有同职责模块，扩展它而不是重复创建。公共类型从同一 Schema 推导，Host 和 Client 各自保持明确编译面。

## 4. 定义协议：旧角色不动，新定义单独版本化

### 4.1 统一规则

- 旧 RoleProfile 仍为 `harness.nova/v1`。
- 新 RoleWorkContract、TeamWorkflow 使用 `harness.nova/v2`；这里只新增两类文档，不把所有旧 API 升级成 v2。
- 仅在新文档边界采用严格对象 Schema，未知字段报错；不趁机改变旧文档兼容行为。
- `metadata` 固定为 `id`、`displayName`、`description`、`version`；id 沿用现有 identifier 规则，version 使用明确 semver。
- 引用统一用 `{ id, version }` 对象，不用字符串拼接，避免带 `@scope` 的名称歧义。
- 已发布内容不可变；内容变化必须增加版本。同版本同 checksum 重发返回同一结果，同版本不同内容返回冲突。
- checksum 使用现有 canonical checksum 工具；声明数组保持业务顺序，集合字段显式规范化，不随便给所有数组排序。
- checksum 用于一致性和内容核对，不等同签名、登录身份或发布授权。
- 文档不包含凭据、绝对本机路径、任意可执行代码、外部自动下载命令。

### 4.2 RoleWorkContract 的字段

| 字段 | 必需／默认 | 含义和校验 |
| --- | --- | --- |
| `apiVersion`、`kind`、`metadata` | 必需 | kind 固定 RoleWorkContract |
| `roleRef` | 必需 | 已发布 RoleProfile 的精确 id＋version |
| `entrySkill` | 必需 | `capabilityRef` 精确版本＋`path` 包内入口；必须在该岗位解析出的允许能力中 |
| `inputs` | 默认 [] | 字段数组：key、label、description、type、required、公开 default、enum；不支持 secret |
| `contextRefs` | 默认 [] | 逻辑别名数组，运行时由项目配置解析；不是 URL／路径执行权限 |
| `outputs` | 至少 1 | id、label、kind、required、description；kind 为 file／git-diff／test-report／remote-reference |
| `validators` | 默认 [] | id、checkRef、required、outputRefs、timeoutMs；引用部署／项目显式信任的检查器 |
| `review` | 必需 | mode=none／initiator／project-reviewer；project-reviewer 必须能解析可信身份，否则不能使用 |
| `limits` | 必需 | maxAttempts、maxSteps；其他预算从部署 Config 解析，不能写死全局常量 |

输入 type 先支持 string／number／boolean／enum／string-array；数组、文本和总字节都有 Config 上限。复杂表单以后通过独立 Schema 版本扩展，不开放远程 `$ref` 或 Schema 脚本。每个输出 id 和输入 key 在本定义中唯一。

入口 path 必须是安装收据内的普通文件：拒绝绝对路径、`..`、盘符、UNC、符号链接逃逸。必须验证最终真实路径仍位于已校验的不可变安装目录中；不同平台路径大小写／链接差异有测试。

### 4.3 TeamWorkflow 的字段

| 字段 | 必需／默认 | 含义 |
| --- | --- | --- |
| `apiVersion`、`kind`、`metadata` | 必需 | kind 固定 TeamWorkflow |
| `inputs` | 默认 [] | 与作业相同的公开输入结构 |
| `members` | 至少 1 | instanceId、roleRef、displayName、可选 modelRef、worktree；instanceId 是团队内唯一成员实例，不是 role ID |
| `tasks` | 至少 1 | 见下表；必须 DAG 无环 |
| `limits` | 必需 | maxParallelMembers、maxAttemptsPerTask，均不大于部署上限 |
| `finalReview` | 必需 | 同作业 review 的身份规则 |

节点字段：

- `id`、`title`、`assignee`：负责人必须存在于 members。
- `workRef`：已发布作业精确版本，其 roleRef 必须与该成员 roleRef 一致。
- `dependsOn`：直接依赖的节点 id，无重复、无自身依赖、无环。
- `inputBindings`：目标作业输入 key → `{ from:'workflow-input', key }`；类型一致，必填覆盖完整，不用字符串表达式求值。
- `artifactInputs`：`{ fromTask, outputId, as }` 数组；fromTask 必须是当前节点直接依赖，输出存在且类型允许。需要跨越中间节点时显式增加依赖。
- `writeScopes`：协作声明的相对路径集合，沿用现有校验，不当作安全沙箱。

起步不引入任意 if 表达式、用户 JS 条件、递归团队和无限循环。遇到可选 UI／运维步骤可提供不同模板；需要真实条件分支时增加受限、可测试的结构化条件，不用 eval。

## 5. Hub 数据与 API

### 5.1 新增定义表，而不是重做 Catalog

建议新增 `WorkDefinition` 和 `WorkDefinitionVersion`：

- WorkDefinition：内部主键、kind、publicId、displayName、description、defaultVersion、revision、createdAt／updatedAt、deletedAt；唯一 `(kind, publicId)`。
- WorkDefinitionVersion：主键、definitionId、version、document JSON、checksum、可选 origin JSON、createdAt；唯一 `(definitionId, version)`。
- origin 由来源适配器生成，仅允许 sourceId、GitLab projectId、commitSha、manifestPath、archiveSha256 等可追溯字段；不得从普通客户端自报为可信。
- 没有 pending／approved 等审批状态。发布就是校验通过后写入不可变版本；软删除只影响新发现，不破坏历史 Run 复核。
- defaultVersion 是显式指针，首次发布可设；后续可由发布者明确切换并做 revision CAS，不按 createdAt 猜最新，更不能用默认指针改变运行中的版本。

PG 发布事务只做确定的数据操作：验证引用后，在事务内复核精确引用与 checksum、插入版本、按 expectedRevision 更新默认指针。CAS 未命中回滚返回 409；引用并发修改须使用一致快照或再次按校验和核对。不要让事务包住 GitLab 下载或模型调用。

### 5.2 新增 REST 路由，现有 /roles 和 /resolve 不改语义

以下路径相对现有 `/api/v1`，为**待新增**：

| 方法／路径 | 请求和响应要点 |
| --- | --- |
| GET `/work-contracts` | 分页＋roleId 搜索，返回默认版本摘要和兼容要求 |
| GET `/work-contracts/:id/versions/:version` | 不可变完整定义＋checksum |
| POST `/work-contracts/validate` | dry-run，返回字段错误、缺失引用、能力／权限／入口兼容问题；不保存 |
| PUT `/work-contracts/:id/versions/:version` | 发布确定版本，body=document＋expectedRevision＋setDefault；同内容重试幂等 |
| GET／GET version／POST validate／PUT version `/team-workflows` | 同上，用对应团队定义 |
| POST `/work-resolutions` | type=work／team，definitionRef，已选择的角色覆盖；返回可执行定义快照 |
| GET `/work-features` | protocolVersions、支持的 kinds／inputTypes／outputKinds；不能返回可执行插件对象 |

沿用现有 HTTP 错误处理风格，不把 Hub 和 Host 两种响应强行统一。若项目没有当前 requestId，则在已有请求链上补，不另建网关。

验证／解析返回：`errors[{code,path,reference?,messageKey}]`、warnings、definitionChecksums、精确 role／capability 版本、安装顺序、所需配置的字段描述、最小 Client 协议要求、snapshotChecksum。**所需配置只能返回需求，不返回 Secret 值。**

旧 RolesService 当前按最新已发布记录读取。新解析器必须有 `getPublishedVersion(id, version)`，不能先按 latest 解析再把版本号改成要求值。继承链也要锁定：角色 v1 若只保存父 id，则本次解析同时生成并保留父角色 id／version／checksum 快照；要复现时读取快照确定的版本，不重新找最新父版本。

能力版本同样锁定下载身份、runtimeBinding checksum、source locator／commit／integrity；不能只锁包名和版本字符串。无法重现的旧定义不假装可复现，应返回 `WORK_REFERENCE_UNRESOLVED` 并提示维护者修复版本。

### 5.3 定义来源接入

先支持 Hub Admin 表单／版本发布 API；同时支持从已配置 GitLab 来源选择工作定义文件导入。复用来源配置、权限、网络边界和确定 commit 的下载能力。

不要把 WorkContract 伪装成可执行 Plugin，不强行扩展现有 CapabilityType 枚举。作业与团队是定义；引用的 Skill／MCP／Plugin 仍走原 Catalog 和安装器。GitLab 定义导入应作为现有同步服务下独立的类型路由，返回 discovered／created／unchanged／conflict 统计。

HTTP 入站不得允许用户传任意 URL 让 Hub 带来源 Token 抓取；只接收已配置 sourceId＋项目选择，服务端确认属于允许组，生成最终访问 URL。ZIP／归档路径防逃逸仍由已有下载器负责。

### 5.4 免登录保持现状，但不制造“伪多租户”

本任务只在 Hub 保存公共模板，不新增集中个人 Run、个人 Token 或私有成果 API，因此不强迫当前免登录 Hub 接入 SSO。公共模板写入继续遵守当前部署的管理访问策略，清楚标注免登录模式没有真实个人身份保障。

个人运行数据默认留在桌面。以后要集中化，先有真实身份、项目 ACL 与服务端校验，再增加同步模块；不能通过提交 userId／tenantId 参数假装隔离已经完成。

## 6. 本地运行数据与状态写入

### 6.1 官方存储复用

通过公开的 `defineDomain`／`domainTable`／`ctx.storageDomain.open()` 声明企业领域；使用部署已挂载的 JSON／SQLite 后端，不新增本地 PG、文件数据库或第三套持久化引擎。缺少 storage-domain 时新工作功能明确不可用，旧 Hub／角色功能仍正常。

**不要把新 Run、测试报告和历史塞进 credentials。** 现有角色模板可继续读旧记录，新工作数据放自己的领域；Secret 仍由原 credentials 保存。

一个 Run 记录是最小原子写入单位，包含状态快照、任务、成员、轻量回执和待执行 effect 清单。大文件／测试日志放独立获准制品目录，只存引用和 hash，避免每次写入几 MB 聊天内容。

本地 Run Schema 由桌面企业层唯一拥有，使用现有版本的 Schema 依赖；公共工作定义仍由共享 contracts 校验，不在桌面手写第二份。若领域记录内嵌原始公共定义，恢复时必须再次经共享 Parser 准入，成功前不得建立可执行映射。新增 package 依赖声明也要进入锁文件和离线材料，不能仅因其他包用了 zod 就依赖未声明的传递导入。

字段至少包括：

```text
schemaVersion, runId, namespace, workspaceId, leadSessionId
definitionSnapshot, snapshotChecksum, roleAndCapabilityLocks
inputRevision, revision, lifecycle, pauseReason, createdAt, updatedAt
members[instanceId, roleRef, officialName, sessionId?, provisioningState]
tasks[taskId, revision, assignee, officialTaskId?, status, attempt, inputFingerprint,
      submission?, validatorReceipts[], review?, acceptedFingerprint?]
pendingEffects[effectId, kind, intentDigest, state, officialReceipt?]
```

`namespace` 来自 Host 认可的 Hub 部署身份＋当前本地数据空间；workspaceId 复用官方存活会话 cwd 的现有计算，不信任浏览器提交绝对目录。若一个 OS 用户给多人共享同一 DSH_HOME／数据空间，不承诺自然隔离；要分开 OS 账号或配置独立用户数据空间。

### 6.2 CAS 必须在串行更新槽内检查

`table.update(runId, current => ...)` 使用官方 domain 写入链；在同步纯变换中验证 expectedRevision、当前状态和输入 revision，再返回新记录。不能在 update 之前读 revision 后直接 put 覆盖。

同一 Run 的任务和 pending effect 放同一条记录，可一次原子更新。全局创建／幂等索引若跨记录，没有多记录事务就不能宣称原子：用命名空间级 coordinator 串行创建，并让 Run 自带 clientRequestId／payloadDigest，恢复时扫描核对派生索引。

Run 和每个任务都有 revision：UI 的 work-command 使用 Run revision；模型 submit-result／report-blocker 的 expectedRevision 使用目标任务 revision。任务级 CAS 也必须在 Run 的原子 update 内完成，成功后同时递增 Run 与目标任务 revision；无关任务更新不能无谓地让所有并行成员的提交失效。输入 fingerprint 是独立的过期依据，不由 revision 替代。

官方 domain 不自动解决跨 Host 进程同目录写入。部署必须限制同一企业运行数据空间只有一个写入 Host；检测到不受支持的共享写入时拒绝执行。不要用只有内存 mutex 的实现宣称已经支持多进程。复用并验证既有单实例／进程锁能力，无法确认时将此项作为上线阻塞。

### 6.3 模型可见内容必须进入官方日志

Run 状态属于非会话数据；一旦把作业说明、用户输入、校验结果或交接包送给模型，就通过官方记录的消息／工具结果进入 Session。采用已支持的 message source 字段或企业声明合并，不改官方 Session 事件格式。

日志重放应能知道该次用了哪些输入和规范。敏感业务文本也受公司保留策略约束；Secret、环境变量值和原始认证错误不得进入消息。

## 7. 状态与动作，规定清楚才可闭环

### 7.1 Run 生命周期

`draft → checking → running → completed`；任何非终态可进入 `paused`，带明确 reason；显式取消进入 `cancelling → cancelled`。不可恢复的内部状态损坏进入 `failed`。review 中的任务不代表整个 Run 出错。

暂停原因示例：missing-input、missing-configuration、needs-human、provider-unavailable、recovery-required、unknown-external-outcome、budget-exhausted。状态码用于路由，UI 使用本地化文案和下一步动作。

### 7.2 任务状态和迁移

| 动作 | 前提 | 结果 |
| --- | --- | --- |
| 准备输入 | 定义／配置／上游已通过 | waiting-input／blocked → ready |
| 分配并开始 | ready，负责人实例可用，当前 revision 一致 | running；官方任务进入 in_progress |
| 提交产物 | 当前负责人、运行中、attempt 和输入 fingerprint 一致 | submitted |
| 开始验证 | submitted，制品已封存准入 | validating |
| 检查失败 | 必需检查不通过／基础设施不可验证 | needs-rework 或 paused；不能 accepted |
| 检查通过 | 所有必需检查通过 | 按 review 到 awaiting-review 或接受准备 |
| 人工接受 | 可信 UI 操作者可决定，引用当前提交 hash | 接受准备 |
| 提交原生完成 | 接受准备已持久化；官方 complete 成功／已核实完成 | accepted；再放行下游 |
| 需求变更 | 用户明确确认，revision CAS 一致 | 受影响结果标 stale，暂停并重新准备 |

`accepted` 必须表示原生任务完成已核对，不在它仍 in_progress 时先显示最终绿色。可以增加内部 `accept-committing`，但不当作已交付。

删除／停止一个业务任务不能偷偷改 DAG；在新 definition／input revision 下显式生成新计划。原生 `inactive` 只意味着没在执行，不映射为 completed、accepted 或 blocked。

### 7.3 原生任务与业务状态的映射

- waiting／blocked／ready 对应原生 pending，或尚未物化的节点。
- running／submitted／validating／awaiting-review／needs-rework 对应原生 in_progress；验收前保持未完成，下游原生依赖不会解除。
- accepted 对应经核实的原生 completed。
- stale 的旧 completed 保留历史，Host 先阻断后代执行，再通过公共 reopen 调整；无法安全调整时进入 paused，不强行篡改官方日志。
- 全部必需任务 accepted 后还需集成回归和最终确认，才是 Run completed。

## 8. 精确执行时序

### 8.1 预览，不启动模型

1. UI 从官方会话列表选项目／目标会话，通过 Host 获取场景。
2. Host 取 Hub 确定版本解析快照，校验协议、所有引用和部署限制。
3. 检查所需能力、个人参数、入口 Skill、项目上下文别名、检查器、预算和持久化。
4. 缺参数时返回对应 capabilityId＋fieldKey，并直达现有动态配置区域。Secret 只返回 configured 状态。
5. 返回成员、步骤、必需产物、检查动作、可能外部写入和缺口。此阶段不 spawn、不执行检查脚本、不发模型请求、不静默安装；安装通过明确用户操作或已授权部署默认安装进行。

预览中明确待执行的 Shell／测试动作，复用现有原生权限；点击开始不等于批准所有未来操作。

### 8.2 开始，防重复点击

UI 发送 `clientRequestId`、definitionRef、snapshotChecksum、workspaceId、sessionId、inputs，不发送可执行 runtimeBinding、secret 或任意绝对路径。

Host 重新确认会话、当前快照和配置；同一 requestId＋相同规范化载荷返回同一 Run，载荷不同拒绝。只有预览时相同 requestId 可复用；用户改需求重新生成 requestId。

持久化 Run 与后续 effect intent 后才执行团队创建。用户级 Host 验证 namespace；UI 任意给另一个 workspace／session ID 不构成授权。

### 8.3 成员创建的竞态必须解决

官方 `spawnTeammate` 会接受初始 prompt 并启动子 Agent；不能假设“await 返回后再设置权限也来得及”。

规定：

1. 先持久化 `instanceId → officialName` 的创建意图。name 使用 run 短标识＋实例 ID＋创建尝试号，符合官方命名限制。
2. 注册企业 `agent/created` 和同步 Guard；管理中的 Lead 后代在身份与范围恢复前默认不得调用受管工具。
3. agent/created 内通过真实 Lead 所有权、官方 roster 中相同 sessionId 和预留 officialName 绑定成员；不能仅凭 prompt 文本或“正在创建的第一个 child”推断身份。
4. 在首次模型步骤前完成范围、当前作业上下文和持久映射。对注册顺序、冷恢复、同 Lead 同时创建普通子 Agent 的情况写真实组合测试。
5. 若已发布公共钩子不能保证首步前绑定，则新团队执行功能报告不支持并暂停，不修改官方 Loop 绕过。

初始化采用企业控制的准备阶段，未有 ready 任务的岗位不抢跑。Guard 不仅限制 task complete，也限制在任务未获准时调用本次受管业务工具；普通工具仍遵守原生策略。已授权的终端／脚本不是业务级沙箱，能力边界必须如实说明。

采用按需创建：成员首次有 ready 节点时才 spawn；后续节点复用同一成员。`maxParallelMembers` 限制正在执行／准备执行的成员，不限制模板可列出的总人数；总保留人数另受官方 maxMembers 限制。不要一开始把所有岗位都启动，再假装符合并行预算。

### 8.4 任务分配

创建任务后保留返回 ID 与 revision。节点 ready 时，Host 作为 Lead 通过 `updateTask(... action:'reassign', owner:官方成员名)` 分配；reassign 在官方语义中进入 in_progress，因此只对真正 ready 节点调用。

运行时以成员 instanceId 和真实 Agent 身份核对，角色相同也不能相互代提交。成员上限按官方 retained names 计算，失败名字仍占用，不能无限重试 spawn。

原生 ready／reassign 不自动唤醒成员。Host 记录明确的唤醒 intent，经官方 sendMessage 发送当前作业上下文；成功仅表示消息已被接收，不代表执行成功。恢复时不能自动重复发出未能核实是否接收的消息，必要时暂停让用户确认继续。

### 8.5 技能与上下文

读取该次锁定能力的入口 Skill，校验安装路径和内容 hash，再组装短职责＋当前节点目标＋输入＋上游验收产物摘要＋范围＋输出要求。完整 references 按需读取，避免所有通用技能全文注入。

不伪造自动执行 Skill 的官方 API：技能本质是工作说明，Host 能保证读取和记录，不保证模型遵从。保证交付要靠受控工具、验证器和人工确认。

### 8.6 接受结果，跨存储采用 effect 回执

1. submit-result 校验调用者、attempt、输入 fingerprint，固定本次提交。
2. 检查器在事务／domain update 外运行，使用有限超时和取消。
3. 持久记录验收通过，task 进入 accept-committing，并在同一 Run 原子记录 `complete-native-task` intent。
4. 通过官方 Lead 调用 complete，带最新 expected revision。
5. 保存官方完成回执，状态改 accepted，再唤醒下游。
6. 若第 4 步后崩溃，恢复时读取官方 task；已完成且身份／输入匹配则补回执，否则重试仍有效的状态变更或暂停核对，不能无条件第二次 complete。

这不是 PG 事务，也不是官方 Session 事务；不要声称两边原子提交。

## 9. 工具与调用约束

### 9.1 新增企业模型工具

工具名是待新增，参数 Schema 和结果 presenter 都需实现：

| 工具 | 核心参数 | 谁可用 |
| --- | --- | --- |
| `nova_work_get_assignment` | 可选 taskId；run 从真实 Agent 映射推导 | 当前绑定成员 |
| `nova_work_submit_result` | taskId、expectedRevision、attempt、inputFingerprint、outputRefs、summary | 该节点当前负责人 |
| `nova_work_report_blocker` | taskId、expectedRevision、kind、message | 负责人／Lead |
| `nova_work_get_handoff` | taskId、outputId | 有依赖关系且获准的成员 |

模型不能调用“通过人工验收”“设置 accepted”“修改 review 人”“切换权限”的工具。模型请求外部写入仍走原工具和原生权限，不能在 submit-result 顺便自动发布 GitLab／Wiki。

### 9.2 企业 Guard

在 `tools.guard` 中检查同步快照，禁止在 Guard 内执行网络、测试或等待持久化。规则覆盖：

- 受管任务被模型直接 complete／delete／edit／set_dependencies／reopen／reassign。
- 错误成员 claim、用别的 taskId 提交、过期 attempt 和 inputRevision。
- 管理中 Run 暂停、取消、恢复未完成时，受管业务副作用调用。
- 模型创建／扩张受管团队结构，包括绕过模板 spawn 和伪造同名成员。

原生消息和只读查询按现有权限保留，不因管理一个 Run 就全局封死普通团队。Guard 必须按 Agent／Run 精确作用域注册，卸载撤销贡献；不得降低其他 Guard 的拒绝。

PTC 内嵌调用、动态注册工具、冷恢复和插件热卸载都需覆盖。可信插件直接调用服务不受模型工具 Guard 约束，不将它宣传为阻止恶意本机代码的安全隔离。

## 10. 产物与检查器：防止“模型说测过了”

### 10.1 提交产物

file：经官方 fs 确认可读普通文件；项目根或获准制品目录内；限制数量、大小和类型；拒绝路径逃逸。记录内容 hash、producer task／attempt、需求 revision、相对来源。对可变工作区文件创建获准的不可变制品快照，或每次验证／交接前重验 hash。

git-diff：记录基线 commit、工作树身份、提交 SHA／diff hash、未提交状态；不可假装两个 worktree 自动共享修改。

test-report：结构化报告＋命令 checkRef＋执行回执＋被测代码指纹＋时间；模型附上一段“exit 0”文本不算执行证据。由可信检查器记录真实退出码和必要摘要；日志内容仍可能来自项目，视作数据。

remote-reference：登记受允许系统的资源 ID／版本；若需确认存在则用当前用户获准连接读取，失败显示不可验证。网络错误不能当作不存在或通过。

### 10.2 检查器注册

复用企业插件机制注册检查器，接口分为描述和执行：`id`、`version`、输入产物类型、是否需要用户确认、运行器引用、超时和输出上限；execute 返回 passed／failed／unverifiable 和结构化回执。

内置确定性检查：required-artifacts、artifact-integrity、AC 引用完整性、当前输入／代码版本一致性。项目检查通过部署认可的 checkRef 映射到既有 DSH 工具／运行 Provider，不能直接 Node spawn 绕过官方权限和子进程生命周期。

若当前没有适合 Host 调用的公共运行接口，则先使用官方模型工具执行并由公共工具结果事件采集真实回执；精确关联 run／task／callId。无法建立可信关联时只支持人工核验，标明该检查未自动化，不自行执行任意 Shell 作为替代。

模型评审只作建议性检查，不能替代可执行测试、权限检查或真实业务验收。验证器异常、超时、报告过期均不能变成通过。

### 10.3 集成验证

成员各自测试通过不代表合并后通过。保留现有显式 worktree 审阅与合并，再在集成代码基线上跑回归检查；报告必须关联新基线。工作树合并自身不被视为通过 Git hooks 或 CI 的证据。

## 11. 需求变更、返工、取消与恢复

### 11.1 变更算法

用户提交新 inputs／AC → CAS 写入新 inputRevision 并先冻结受影响节点 → 计算依赖后代集合 → 中止／等待有关调用收敛 → 旧产物标 stale → 更新对应官方任务 → 组装新上下文 → 用户确认继续。

受影响集合由节点输入绑定及 artifactInputs 推导，不默认重跑全队。已发出的远端写入可能无法取消，标记 outcome-unknown 并要求查询核对；不能把 AbortSignal 已触发当作远端没有生效。

若业务材料来源虽同 URL 内容已变化，启动／继续时比对版本或 hash；版本不明确时提示重新确认材料。

### 11.2 返工

验收失败保留旧 submission 和问题，增加 attempt；复用成员会话、明确发新作业，不重复创建整个团队。maxAttempts 到上限就暂停请求人工决定，不无限自动重试。预算耗尽不能借切换模型绕过额度。

### 11.3 恢复清单

1. 先打开企业存储、读取受管 Lead 列表并装载默认拒绝策略，后恢复执行。
2. 核实当前 Hub、用户数据空间、workspace 和 Session；错空间不迁移 Secret。
3. 按 Run 的 officialName／sessionId／taskId 对照官方已恢复 roster／任务，不从名字猜所有权。
4. 处理 pendingEffects：找不到回执就核对结果，不一律再次调用。
5. 恢复范围和作业绑定，检查产物 hash、输入 revision 和未决人工确认。
6. 显示“可继续／需要核对／无法恢复”的明确原因。默认不因打开桌面就自动继续有副作用的任务；用户点继续后唤醒必要成员。

名字已占用但创建失败时使用新 attempt 名字并记录关联；官方上限耗尽提示明确，不擦除历史重用名字。Session 缺失不创建冒名空会话续写旧 Run。

### 11.4 卸载与故障保守性

企业插件停用前停止接收新命令、暂停受管 Run、等待在途写入持久化、调用公开 interrupt 停止受管成员，并等待能观测的收敛；不要先撤 Guard 再让活成员继续。

若无法确认停止，就阻止热卸载并要求关闭对应会话或重启，不把“插件已卸载”当成活动任务仍受限制。避免 Guard 因热重载短暂缺失导致任务提前完成。

## 12. 员工 UI 与 Host 路由

### 12.1 页面嵌入现有角色和任务区

- 角色卡片增加“能帮你做的工作”与成果示例，不仅展示 Skill 数量。
- 开始表单由作业 inputs 生成，支持关联工单和当前项目；默认值不可带 Secret。
- 计划页明确单 Agent／团队、负责人、依赖、检查和外部写入，缺参数一键跳现有配置。
- 我的工作显示当前步骤、阻塞、待我确认、下一步；高级区可看模型／能力／版本。
- 团队编辑器用成员选择、节点表单、依赖选择和产物选择生成同一份定义；JSON 是高级编辑，不是另一套数据。
- 结果页显示真实产物链接、测试回执、未验项、人工决定和交付摘要，不显示内部思考链。

### 12.2 Host 路由采用已有 connection.fetch.register

当前前端 `invoke()` 调用 `/api/nova-hub/<path>`，有 `{ok,value}`／错误封装。新增路径继续使用同一鉴权通道，不新开 localhost HTTP 端口，不让浏览器直接拿 npm／GitLab Token。

当前注册器有默认允许 GET／POST 的分支，错误统一映射 400。新工作路由必须明确 method，并按稳定错误类型映射 409 等状态；不要沿用默认分支让写动作也能 GET，也不要为了新路由全局改变旧接口错误含义。参数解析和大小限制在任何副作用前完成。

由于现有路由精确匹配，可使用以下相对名，而非假设它支持动态 URL 参数：

| 路径 | 请求 |
| --- | --- |
| `work-catalog` | GET，角色／关键字／分页 |
| `work-preview` | POST，definitionRef、workspaceId、sessionId、inputs |
| `work-start` | POST，clientRequestId、snapshotChecksum 等 |
| `work-runs` | GET，当前 namespace／workspace 的分页摘要 |
| `work-run` | GET，runId 查询参数 |
| `work-command` | POST，runId、expectedRevision、action、actionPayload |

command action 仅支持明确的 continue、cancel、update-inputs、review、retry、reconcile。每种动作判别联合 Schema，不允许任意 path／method／serviceName 转发。

免登录本地模式的 initiator review 表示当前用户数据空间内的操作者确认，不等同企业实名审签。优先使用已有官方用户交互机制；若使用 UI 路由，应有官方连接鉴权、精确 Run／提交绑定且不暴露同等模型工具，不能采信 body 中的 `isHuman:true`。project-reviewer 需要实际可信身份与项目权限，缺少时明确不支持，不自行加一个 reviewerId 输入框冒充授权。

每个响应带 Run revision；UI 409 后重新读取并提示变化，不自动覆盖。后端数据错误不在浏览器 console 打完整正文。高频进度优先使用已有连接通知能力；若没有公开通知入口则 bounded polling，仅在页面可见／工作活动时运行，并在卸载取消。

workspace 查询参数延用现有 invoke 的作用域选择。body 如带 workspaceId，必须与已准入查询作用域一致；不能 query 选择 A 的生命周期而 body 却读写 B 的 Run。所有 Run ID 再核对本地 namespace、workspace 和实际 Session。

## 13. 兼容与部署配置

新增 `workEnabled` 默认 false，作为部署发布开关，不关闭旧角色能力。其他 Config：maxRunBytes、maxInputsBytes、maxArtifactBytes／Count、maxParallelMembers、maxAttempts、validationTimeoutMs、effectRetention、dataNamespace 等都显式校验；协议和安全常量不伪装成可调权限。

新客户端遇旧 Hub：保留原 AI Hub／角色入口，新作业明确提示 Hub 尚不支持。旧客户端遇新 Hub：旧接口响应语义不变。新模板协议不支持时拒绝，不当旧模板解析后静默丢字段。

旧个人 RoleTemplate 继续使用原存储和运行路径。需要升级为受管 TeamWorkflow 时提供显式“转换预览”：旧 instructions 作为用户补充说明，不推断为完整 SOP；member 映射到唯一 instance；原 tasks 进入待补 workRef／产物／验收的编辑状态。只有完整验证通过、用户确认后才发布新模板。不自动迁移运行中的旧团队。

新工作与旧角色逻辑共存；同一 Lead 最多一个活动受管 Run，旧 role-apply 不能中途覆盖它的范围。完成／取消后释放企业限制时不得移除原角色／原生 Guard；按贡献的 disposer 分别撤销。

## 14. 共享引擎与构建注意

当前桌面通过 `apps/nova-enterprise/scripts/bundle-engine.mjs` 将 Hub 的 contracts／core／installer 打入 `lib/engine.js`。新 Schema 和纯解析函数优先沿用这条共享路径，扩展企业消费端 Parser 签名和准入，不复制两份长期不同步的规则。

构建时需要 Hub 的已构建共享包；成品运行不需要第二个源码仓库。更新 Hub contracts 后必须重新生成 engine 制品，记录 package version＋源文件 hash＋协议版本；只有 TypeScript 编译成功而旧 engine 未更新，不算完成。

坚持 pnpm 10.34.6 和现有离线安装方式，不引入运行时拉取新 Python／Node 包。新增依赖确有必要时必须提供完整锁文件、store／私有源原始包补充材料和离线安装证据。优先复用已有依赖。

## 15. 完成标准

实现需同时满足 04 中的验证矩阵、T00～T12 任务证据、旧功能回归和至少一条真实内网业务闭环。任何涉及官方扩展点保证、跨进程写入、真实外部权限或代码执行回执的缺项，必须明确标“未验证／阻塞”，不能用 Mock 成功替代。

## 16. 请求与返回样例，避免前后端各自猜字段

下面 JSON 是待实现协议的示意值；真实 UUID、checksum、workspace 和 Session 必须由系统提供，不照抄占位字符串。

### 16.1 预览请求

发送到 `/api/nova-hub/work-preview?workspace=<当前已准入workspaceId>`：

```json
{
  "type": "team",
  "definitionRef": { "id": "existing-feature-delivery", "version": "1.0.0" },
  "workspaceId": "<host-workspace-id>",
  "sessionId": "<official-lead-session-id>",
  "inputs": { "issueKey": "DEMO-428", "changeId": "batch-assign", "module": "工单管理" }
}
```

成功 value 返回 snapshotChecksum、canStart、缺口、计划摘要和公开输入；canStart=false 不必当成网络错误。例如：

```json
{
  "ok": true,
  "value": {
    "snapshotChecksum": "<canonical-sha256>",
    "canStart": false,
    "blockers": [
      { "code": "WORK_MISSING_CONFIGURATION", "capabilityId": "<actual-jira-hub-id>", "fieldKey": "JIRA_TOKEN", "secret": true, "action": "open-capability-configuration" }
    ],
    "plan": { "memberCount": 4, "taskCount": 4, "automaticProductionDeployment": false }
  }
}
```

JIRA_TOKEN 是示例字段，实际值来自能力动态 Schema。blocker 不包含原值、来源账号和 Authorization Header；UI 用 capabilityId 调现有配置表单。

### 16.2 开始请求

```json
{
  "clientRequestId": "<uuid-generated-once-for-this-start>",
  "type": "team",
  "definitionRef": { "id": "existing-feature-delivery", "version": "1.0.0" },
  "snapshotChecksum": "<canonical-sha256>",
  "workspaceId": "<host-workspace-id>",
  "sessionId": "<official-lead-session-id>",
  "inputs": { "issueKey": "DEMO-428", "changeId": "batch-assign", "module": "工单管理" }
}
```

start 返回 `{ok:true,value:{runId,revision,lifecycle}}`。真正工作状态由后续读取决定，不能将返回成功理解为所有成员、检查和交付均完成。

### 16.3 模型提交

run 和成员身份由工具真实调用 Agent 推导；工具参数里不接收 caller／userId／accepted：

```json
{
  "taskId": "backend",
  "expectedRevision": 3,
  "attempt": 1,
  "inputFingerprint": "<current-input-fingerprint>",
  "outputRefs": [
    { "outputId": "api", "kind": "file", "relativePath": "docs/api/batch-assign.md" },
    { "outputId": "implementation", "kind": "git-diff", "baselineCommit": "<approved-baseline>" },
    { "outputId": "tests", "kind": "test-report", "executionReceiptId": "<host-recorded-receipt-id>" }
  ],
  "summary": "已实现批量指派；提交当前差异和测试回执待验证。"
}
```

这里 outputRef 每个 kind 有独立严格 Schema；relativePath 还需 Host 真实解析，executionReceiptId 还需核实关联的 task／attempt／代码版本。只有字符串看起来正确不够。

### 16.4 UI 人工确认

```json
{
  "runId": "<run-id>",
  "expectedRevision": 12,
  "action": "review",
  "actionPayload": {
    "taskId": "clarify",
    "submissionId": "<current-submission-id>",
    "submissionDigest": "<current-submission-sha256>",
    "decision": "accept",
    "note": "确认本次范围和验收标准。"
  }
}
```

decision 只允许 accept／request-changes，后者有明确问题；操作者身份由连接／交互系统获得，不接收自报 reviewerId。

## 17. 稳定错误与用户下一步

| 代码 | HTTP／模型结果 | 用户下一步 |
| --- | --- | --- |
| WORK_DEFINITION_UNSUPPORTED | 兼容性失败 | 升级对应 Hub／Client／engine，不降级宽松解析 |
| WORK_REFERENCE_UNRESOLVED | 422／工具领域错误 | 维护者修复明确版本或来源 |
| WORK_MISSING_CONFIGURATION | 预览 blocker，start 422 | 打开对应能力参数表单 |
| WORK_STALE_REVISION | 409／工具领域错误 | 重读最新状态后重新确认 |
| WORK_TASK_NOT_ASSIGNED | 403／工具领域错误 | 返回当前分配，不替别人提交 |
| WORK_ARTIFACT_STALE | 422／工具领域错误 | 重验／重新提交当前版本产物 |
| WORK_VALIDATION_UNVERIFIABLE | 暂停原因／工具领域错误 | 修复环境或由获准人核验，不自动通过 |
| WORK_REVIEW_UNAVAILABLE | 422／工具领域错误 | 使用受支持的确认方式，不能伪造审核人 |
| WORK_RECOVERY_REQUIRED | 409／暂停原因 | 核对回执后继续 |
| WORK_SINGLE_WRITER_REQUIRED | 409／启动禁用 | 使用独立数据空间或修复单实例约束 |

错误结果只给稳定代码、字段路径、公开修复动作和 requestId；原始远端异常不透传。为新错误更新中英文界面字典和对应测试。
