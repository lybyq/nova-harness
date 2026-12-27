# Nova 企业默认 MCP、团队可视化与角色 Skill 清单

核对日期：2026-10-14。本文对应本机 `E:/ai/super-harness` 桌面代码与 `E:/ai/nova-harness` Hub 代码；不是对内网部署环境的验收报告。当前内网代码可能与本机不同，迁入前应比较差异。

本文给出实施方案和候选资源清单，不代表这些候选已经下载、安装、写入角色或通过内网业务验收。没有改动 Agent Loop、现有角色数据、凭据或正在运行的服务，也没有提交、推送或上传私有源。

## 1. 三个问题先给结论

1. 默认 MCP 应通过企业默认能力清单 + 初始化向导 + 官方 MCP Provider 加载。现有单资源安装、配置、启停、更新、移除与启动恢复可以复用；“默认装指定 10 个 + 统一配置向导”尚未实现。默认安装不是不可移除，也不等于默认授予业务写权限。
2. 团队可视化是中等成本：后台已有成员设置、任务依赖 DAG 校验、官方团队调用、任务查询与工作树成果审阅；主要缺的是面向普通用户的任务编辑与运行展示。不需要重写协作引擎。当前成果执行仍可能失败或部分成功，界面必须如实显示。
3. 建议 Hub 默认提供 9 个业务角色，允许克隆、自定义和组合。本清单给出每个角色不少于 10 个候选 Skill，区分默认装配、按技术栈和按需启用。一个 Skill 可以被多个角色引用，只存储和安装一份；“角色有 20 个能力”不代表每轮把 20 份全文都塞进模型上下文。

## 2. 当前代码实际具备什么

| 位置 | 已有能力 | 不能据此声称已经具备的能力 |
| --- | --- | --- |
| `super-harness/apps/nova-enterprise/src/lifecycle.ts` | 单资源 add/update/remove/enable/disable/reload/rollback；配置后协调运行实例；恢复已有 desired state | 首次启动默认安装指定 MCP 清单、批量安装向导 |
| `super-harness/apps/nova-enterprise/src/index.ts` | 官方 Host 路由、每个资源的动态配置与凭据存储、启动恢复 | 批量配置提交接口、默认能力清单版本管理 |
| `super-harness/apps/nova-enterprise/src/client/HubPanel.tsx` | 从资源声明生成参数表单；安装、配置、增删等入口 | 自动分析任意 npm 包并准确猜出所有 env 字段 |
| `super-harness/apps/nova-enterprise/src/client/RoleWorkspace.tsx` | 角色选择、团队成员设置、模板保存、任务 JSON、团队查询和成果审阅 | 可视化任务增删、依赖选择与任务画布 |
| `super-harness/apps/nova-enterprise/src/team-settings.ts` | 最多 20 个成员设置、最多 100 个任务；检查重复 ID、缺失依赖、循环与非法写入范围 | UI 的拖拽交互、运行态任务编辑 |
| `super-harness/apps/nova-enterprise/src/role-runtime.ts` | 解析角色能力、按需要安装/启用、注入官方会话；调用官方团队与任务服务 | 默认给每个新用户完成全部 MCP 初始化 |
| `nova-harness/manifests/roles/` | 7 个业务角色 + `base-developer` 基础模板 | 用户要求的交付统筹、运维这两个默认业务模板 |

已有业务模板为 `product`、`frontend`、`fullstack`、`backend`、`qa`、`designer`、`architect`。`base-developer` 是继承基底，不算一个业务岗位。现有 seed 只补缺失记录，不覆盖内网修改；模板是否在桌面可选还取决于资源同步和有效角色发布，不是把 YAML 放进去就一定可用。

当前角色迁移工具是 `nova-harness/scripts/import-desktop-roles.ts`：默认 dry-run，显式 `--apply` 才写入；已有同版本发布内容不可悄悄覆盖。它会验证能力存在与 DeepSeek 绑定。这里的发布是可执行资源校验与版本管理，不要求额外管理员审批。

## 3. 指定 10 个 MCP 的默认加载方案

### 3.1 推荐的职责分工

| 层 | 应负责什么 |
| --- | --- |
| Hub | 准确的资源 ID、不可变版本、内网下载来源、运行绑定、依赖、公开参数与密钥字段声明 |
| 企业部署配置 | 默认资源 ID 与版本清单、内网源、可信主机、默认公共地址、初始化清单版本 |
| Desktop 企业插件 | 首次初始化、统一参数向导、逐资源结果、用户启停/移除/增装、重启恢复 |
| 官方 MCP Provider | stdio 子进程或受支持 HTTP MCP 的连接、工具注册、实例释放 |
| 角色 / 团队 | 工作职责、输出要求、应启用的 Skill 和工具视图；不保存个人密码或冒充业务权限 |

安装方式为：内网 GitLab / npm 私有源 → Hub 的精确版本资源 → 现有安装引擎与本地可验证缓存 → 企业配置与凭据 → 官方 Provider。不要在 Agent Loop 内直接启动 npm 命令，不要依赖公网 `npx 包名@latest`。

建议用户体验：

```text
首次打开 Nova
  → 读取企业默认 MCP 清单
  → 逐项下载精确版本，复用已验证的本地缓存
  → 无需用户参数的 MCP 自动连接
  → 弹出“配置企业工具”：按 MCP 分组，显示说明、必填、默认值
  → 保存后统一协调加载，逐项显示“可用 / 待配置 / 连接失败”
  → 个别失败不遮盖成功结果，也不把失败资源说成可用
  → 后续在 AI Hub → 已安装 → 工具配置中继续修改
```

这三个技术状态不是资源审核流程。用户没有账号、Token 或权限时，应保留“已下载，待配置”，不能伪造凭据或强行启动。

### 3.2 参数如何动态读取

MCP 协议本身不统一描述“这个服务启动前要哪些环境变量”。配置字段应由包作者或 Hub 适配清单声明。桌面读取这些声明生成表单，而不是给 Jira 写死一份表单后复用。

每个字段需要：稳定名称、中文名称、说明、类型、必填、默认值、选项、敏感标记；运行绑定再说明字段映射到 env、args、headers 或受支持的配置文件。安装精确版本时，字段定义也应与该版本对应。当前配置路由主要读取 capability 级字段；未来应补齐版本级配置校验和迁移，避免升级前后 schema 错配。

公开地址可以给企业默认值；个人账号和 Token 独立保存。凭据按 Profile / 安装范围 / 资源 ID 隔离，沿用官方 credentials 与 Windows DPAPI。两个 MCP 都叫 `TOKEN` 也不能串值。只有对应资源启动时才注入该实例，不写入全局系统环境、Git 仓库、角色模板或模型提示词。

“统一配置”指同一个管理界面；不是强迫所有 MCP 共用一组账号。可以增加显式的凭据复用引用，但只能由用户确认使用范围，不能仅凭字段同名自动复用。

### 3.3 可插拔、移除与新增

| 操作 | 预期行为 |
| --- | --- |
| 暂停 | 停止对应运行实例、移除该实例的工具注册，保留包与配置；当前会话忙碌时提示安全切换时机 |
| 恢复 | 使用已有精确版本和配置重新连接；不重复下载 |
| 移除 | 从用户 desired state 移除并停止；包缓存与凭据是否清理分开询问，不默认删除工作成果 |
| 再安装 | 用户主动恢复；可选择复用保留的配置 |
| 继续增加 | Hub 搜索安装，使用相同的字段声明、凭据和 Provider 流程 |
| 更新 | 解析新版本、验证来源与兼容性；有新增必填字段时提示补充，不冒充已连接 |
| 新增企业默认项 | 清单版本变化后提示安装新增项，保留用户停用和移除的选择 |

必须记录用户对企业默认项的主动移除/停用覆盖。不能每次启动都用默认清单“纠正”用户并偷偷装回去。清单中“默认提供”和角色中的 `required` 也要区分：现有角色所必需的能力不能直接绕过，需先修改或切换该角色。允许自由移除的通用 MCP 不应全都放入基础角色的 required。

同时要区分“进程已连接”和“当前角色可用的工具”。你可以要求 10 个 MCP 默认安装并在配置后保持连接，但角色仍应控制工具可见范围，避免大量无关工具干扰模型。工具过滤不等于业务服务端 ACL 或操作系统沙箱。

### 3.4 需要补的代码，不改 Agent Loop

以下是拟新增的实现划分，不是已经存在的接口名：

1. **DefaultCapabilityBootstrap**：在企业插件 Config 中声明默认清单；记录清单版本、安装结果与用户覆盖，支持失败重试和重启续接。
2. **批量准备接口**：解析全部资源的精确版本、依赖、配置声明和安装计划，返回每个资源的真实准备状态。
3. **批量配置接口**：先校验输入，再保存配置，最后一次协调运行实例；返回每项结果。不要暗示多个包下载、凭据写入和远程连接是一个可整体回滚的事务。
4. **统一 MCP 配置页**：分组表单、必填校验、已保存密钥不回显、失败定位、单项重试与稍后配置；资源详情页和统一页共用字段渲染器。
5. **生命周期改进**：现有 `configure()` 会关闭并恢复同一 lifecycle 下的全部资源。不能在向导里循环调用 10 次现有保存接口，导致全量重启 10 次。先实现批量协调，或精确影响范围的重载。
6. **运行验证**：分别测试缺凭据、失效凭据、安装失败、权限不足、手动移除后重启、清单升级、离线缓存、版本字段变更、会话忙碌和同名 env 隔离。

### 3.5 目前可确认的 10 个资源情况

| 资源 | 本机可确认的信息 | 带入内网前仍要确认 |
| --- | --- | --- |
| YApi | 适配清单有 `@nova-cbb/yapi-mcp`，Hub ID `yapi` | 内网实际版本、bin、env、服务地址与账号权限 |
| Memory | `@nova-cbb/memory-mcp`，Hub ID `memory` | 存储路径、持久化范围、实际包版本 |
| Nova UI Plus | `@nova-cbb/nova-ui-plus-mcp`，Hub ID `nova-ui-plus` | 包名是否与内网发布一致、组件数据源 |
| MarkItDown | `@nova-cbb/markitdown-mcp`，Hub ID `markitdown` | Python / 转换依赖是否完整并可离线执行 |
| Jira | `@nova-cbb/jira-mcp`，Hub ID `jira` | 内网发布包是否包含当前 env 适配，Token 权限 |
| dbhub | 包名与 Hub ID 均为 `dbhub` | 实际版本、数据库驱动、只读/写入连接 |
| Playwright | 另有 `@playwright/mcp` 适配，示例固定 `0.0.80`，Hub ID `playwright` | 浏览器可执行文件、内网站点白名单；示例版本不是内网已验收结论 |
| GitLab MCP | 用户确认存在此类内网工具 | 准确 Hub ID、包名/仓库、版本、transport、命令和字段声明 |
| CodeGraph | 用户确认要接入 | 同上，另需确认索引生成和更新方式 |
| Wiki MCP | 用户确认要接入 | 同上，确认 Wiki 产品及认证方式；不默认等同 Confluence |

私有 npm 源已知为 `http://npm-registry.esg.classified.cn/`。安装器应使用受信任的内网仓库及完整依赖材料；stdio 运行时不能再次去公网下载包。私有源身份与各 MCP 的 Jira/Wiki 业务身份是两类配置，不能混在同一个 Token 字段里。

## 4. 团队可视化的工作量与实现方式

### 4.1 建议做成两个编辑区和一个运行区

**成员区**：选默认岗位或自定义角色；显示职责、模型、步骤预算、独立工作树；高级参数折叠。模型必须来自已配置的 Provider，而不是任意填一个不存在的模型名称。

当前成员设置按角色 ID 关联，同一个角色至多一条设置。如果要在一个团队里同时放两个“前端工程师”实例，需要增加独立成员 ID，并调整任务负责人、持久化与所有调用方；下文估算不包含这项数据模型扩展。

**任务区**：新增/删除任务；填写标题、说明、负责成员、依赖任务多选、允许修改的目录、交付物说明；正常用户不写 JSON。保留高级 JSON 导入/导出用于迁移和排错。

**运行区**：任务以待依赖、可开始、进行中、完成、失败等界面标签展示，必须映射官方服务真实状态；查看成员会话、任务输出、diff 和待审阅提交。团队部分启动、成员失败、会话结束和重连不能都显示成“运行成功”。

画布节点和依赖线是同一份任务数据的另一种视图，不另建一套调度状态。完成/失败不是用户在设计画布里拖一下就能修改的事实。运行中的任务依赖编辑需要额外后端约束；不要把“编辑模板”和“修改执行中的团队”混为一谈。

### 4.2 成本估算

以下为熟悉本项目的一名前端/全栈工程师的粗略人日估算，包含必要测试与本地联调，不是工期承诺，也不包含内网业务系统排期：

| 范围 | 预估 | 备注 |
| --- | --- | --- |
| 成员选择 + 任务表单/列表 + 依赖多选 + DAG 错误提示 + 模板保存 | 4–7 人日 | 复用现有 tasks/members 数据，价值最高，日常使用不再写 JSON |
| 上述加任务状态看板、结果入口和异常/重连展示 | 合计 7–12 人日 | 需要接口刷新与并发状态测试 |
| 上述加可缩放拖拽 DAG 画布、连线校验、键盘/无障碍与大图适配 | 合计 12–20 人日 | 可选 React Flow 等成熟方案；先验证版本、许可和离线依赖，不默认引入外网 CDN |
| 多人实时协同编辑、运行时改图、复杂调度、自动合并 | 另行设计 | 不是这次“简化团队配置”的必要条件，不能按纯前端小改估算 |

总的判断：做成好用的表单式团队编辑器，成本中等偏小；做完整工作流设计平台，成本明显增加。优先保证成员、任务依赖、成果追踪都可视化，再决定是否需要自由拖拽画布。测试至少覆盖环依赖、删成员仍被引用、删任务被依赖、非法目录、模板往返一致、部分启动失败与结果审阅。

## 5. 默认角色、Skill 与插件如何组织

### 5.1 默认 9 个岗位，技术栈是岗位里的装配选项

| Hub 角色 ID | 显示名称 | 处理方式 |
| --- | --- | --- |
| `product` | 产品经理 | 复用当前 ID，补职责、交付物与 Skill 引用 |
| `frontend` | 前端工程师 | 复用；Vue/React 为互斥或明确选择的技术栈装配 |
| `fullstack` | 大前端工程师 | 复用；前端 + Node.js，按项目选择 NestJS、GraphQL 等 |
| `backend` | 后端工程师 | 复用；Java/Python 为技术栈变体，不强迫混合加载 |
| `qa` | 测试工程师 | 复用；按被测系统选择 Java/Python/前端测试 Skill |
| `designer` | UI/UE 设计师 | 复用；设计规范、研究、交互和原型 |
| `delivery-manager` | 项目交付统筹 | 新增默认模板；组织范围、风险、依赖和交付证据 |
| `architect` | 架构师 | 复用；可演进架构、ADR、数据/API 与风险分析 |
| `operations` | 运维工程师 | 新增默认模板；按 Docker/Kubernetes 等实际环境装配 |

这些 ID 是建议保持兼容的命名，不代表本次已经写入或发布。现有内网如果已占用新增 ID，应先检查内容，不覆盖同名自定义角色。

### 5.2 推荐的装配结构

角色应包含：岗位职责、输入资料、交付物、完成标准、Skill 引用、推荐工具视图和可选技术栈。Skill 是知识和方法，MCP 是执行工具，插件是宿主功能扩展。一个岗位名称的长提示词不等于完整的角色能力。

建议默认模板可克隆成 `my-frontend` 等用户角色。保留默认角色版本与用户覆盖；平台更新不覆盖用户职责或自定义 Skill。多人团队成员各自使用角色装配；单 Agent 多角色组合则需检查冲突，例如 Vue 与 React 规范、两套 TDD 流程或多套视觉风格不能同时强制约束同一任务。

多个 Skill 不必为了分组就封成原生 Plugin。优先由 Role 或 Hub Bundle 引用精确版本资源，便于复用、更新、移除和去重。只有需要增加 Host 服务、UI、事件监听或其他可执行扩展时才开发 DeepSeek 原生 Plugin。Claude 的 `.claude-plugin`、marketplace、hooks、commands、agents 文件不能直接视为 DeepSeek 插件格式；可复用其中的 Skill 内容，但运行功能要单独移植。

下面的“默认”是**建议通过内网适配和验证后成为角色的默认能力**，不是声明已安装；“按栈”按项目选择；“按需”保留在 Hub 可选；“备选”与同类 Skill 二选一。Skill 按任务匹配加载正文，仍需实测官方加载行为、触发准确性和上下文成本，不承诺安装后每次必然触发。

## 6. 调研方法、来源可信度与限制

先查看 skills.sh 榜单，再用 Skills CLI 搜索 Java/Spring、产品需求；通过 GitHub 公开 API 核对仓库 Star、维护状态与提交引用，核对本清单所有 Skill 的真实入口和 frontmatter 名称。网页与 CLI 索引的安装量可能不同，因此不把二者拼成“精确排名”。Star 为整个仓库的 Star，不是单个 Skill 的评分，也不等于企业质量认证。

本次共 9 个角色、164 条角色映射、130 个去重 Skill。配套的 [来源锁定与角色映射 JSON](research-assets/role-skill-catalog-20261014.json) 用于后续镜像与适配，不是 Hub 导入文件。逐项入口可访问和元数据存在已核对；没有全量审计第三方脚本、依赖、许可证附件与每个审计告警，也没有在 DeepSeek/内网逐项跑通。必须保留这两个验证层次的区别。

### 6.1 公开使用量抽样

| Skill | skills.sh 页面安装量快照 | 备注 |
| --- | --- | --- |
| [vue-best-practices](https://www.skills.sh/vuejs-ai/skills/vue-best-practices) | 约 41.0K | 页面三个审计提供者显示 Pass；不是运行验收 |
| [vitest](https://www.skills.sh/antfu/skills/vitest) | 约 40.4K | 需匹配项目测试版本 |
| [nodejs-backend-patterns](https://www.skills.sh/wshobson/agents/nodejs-backend-patterns) | 约 47.6K | 内网依赖和例子需适配 |
| [ui-ux-pro-max](https://www.skills.sh/nextlevelbuilder/ui-ux-pro-max-skill/ui-ux-pro-max) | 约 395.6K | 包含本地数据和 Python 脚本，不能只复制 Markdown |
| [gitlab-ci-patterns](https://www.skills.sh/wshobson/agents/gitlab-ci-patterns) | 约 12.7K | 需改为内网镜像、Runner 和源 |
| [create-prd](https://www.skills.sh/phuryn/pm-skills/create-prd) | 约 10.5K | 页面 Snyk 为 Warn，导入前需看告警原因；不是零风险保证 |
| [springboot-patterns](https://www.skills.sh/affaan-m/ecc/springboot-patterns) | 约 4.2K | 页面与 CLI 检索值可能不同，以导入时快照为准 |

未逐项采样安装量的条目，不标为已达到某个安装量门槛。推荐依据包括岗位匹配度、仓库维护、规范结构与源码入口，而非单一榜单名次。另一次抽样中的 `Jeffallan/claude-skills/spring-boot-engineer` 页面出现 Gen Agent Trust Hub 的 Fail；本清单未将它作为默认 Spring 方案，不能因为仓库高星就忽略单项告警。

### 6.2 来源仓库与可复现引用

下表 Star 是 2026-10-14 GitHub API 查询值；此后会变化。MIT 是仓库 API 或条目声明，不代替逐文件许可检查。Anthropic 仓库并非统一开源许可：本清单中的若干设计/测试 Skill 附 Apache-2.0，而其 docx/pdf/pptx/xlsx 文档 Skill 属 source-available，不能因同仓库其他目录开放就默认整包可随产品分发。[仓库说明](https://github.com/anthropics/skills#about-this-repository)。

| 仓库 | 仓库 Star 快照 | 许可信息 | 本次提交引用 |
| --- | --- | --- | --- |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | 279,034 | MIT | [b92f181b3b74](https://github.com/affaan-m/ECC/commit/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29) |
| [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) | 28,178 | MIT | [19392f7a0826](https://github.com/alirezarezvani/claude-skills/commit/19392f7a08264ed00486a251f5b2098321771f94) |
| [antfu/skills](https://github.com/antfu/skills) | 5,972 | MIT | [feb0f3aba656](https://github.com/antfu/skills/commit/feb0f3aba6566426f12230e7fc7a10d97c1293bb) |
| [anthropics/skills](https://github.com/anthropics/skills) | 181,072 | 按所选目录核对 | [dbd4588f9e10](https://github.com/anthropics/skills/commit/dbd4588f9e1033efb41dad4bef2f7947c8993d44) |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | 40,006 | MIT | [f25421d3f1b8](https://github.com/github/awesome-copilot/commit/f25421d3f1b8b3bb217f78a7c0567cf7ec117cd8) |
| [Jeffallan/claude-skills](https://github.com/Jeffallan/claude-skills) | 11,868 | MIT | [1be15d8064f8](https://github.com/Jeffallan/claude-skills/commit/1be15d8064f88fc25216442406d40add8fd23b53) |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 135,738 | MIT | [7246805992a4](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/commit/7246805992a42b7bba37d4cac83b01416f0c6c44) |
| [obra/superpowers](https://github.com/obra/superpowers) | 298,987 | MIT | [bb92a7774141](https://github.com/obra/superpowers/commit/bb92a77741419a4ab5f06e711a283343f1ada0c3) |
| [phuryn/pm-skills](https://github.com/phuryn/pm-skills) | 27,008 | MIT | [c68487d721e4](https://github.com/phuryn/pm-skills/commit/c68487d721e419ec87af1ae6412a842978eab785) |
| [supabase/agent-skills](https://github.com/supabase/agent-skills) | 2,823 | MIT | [c9be0e931b79](https://github.com/supabase/agent-skills/commit/c9be0e931b7930f7d02126d04774d904c381e7d7) |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 32,399 | 按所选目录核对 | [063bee94c3f4](https://github.com/vercel-labs/agent-skills/commit/063bee94c3f4df8453406c830b0a7df0f2860278) |
| [vuejs-ai/skills](https://github.com/vuejs-ai/skills) | 2,899 | MIT | [c9d355ff23f6](https://github.com/vuejs-ai/skills/commit/c9d355ff23f654309dd02006be671859df0a134c) |
| [wshobson/agents](https://github.com/wshobson/agents) | 40,700 | MIT | [46891e7e60da](https://github.com/wshobson/agents/commit/46891e7e60da0e52baf1050b7b6391b64e84c6d9) |

## 7. 九类角色的完整候选清单

每条的“源码”链接固定到本次提交与具体 `SKILL.md`；“目录”链接是 skills.sh 的该 Skill 页面，便于查看说明和后续使用量/审计信息。目录页面可能更新或暂不可访问，以固定源码为准。用途为本项目的角色装配建议，不是照抄上游能力保证。

### 7.1 产品经理（16 项）

建议交付：需求澄清、PRD、用户故事、验收条件、优先级与迭代范围。

建议 MCP 工具视图：Jira、Wiki、YApi、Memory；必要时浏览器。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [create-prd](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/create-prd/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/create-prd) — phuryn/pm-skills | 形成需求文档与范围 | 默认 |
| 2 | [user-stories](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/user-stories/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/user-stories) — phuryn/pm-skills | 编写用户故事和验收条件 | 默认 |
| 3 | [job-stories](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/job-stories/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/job-stories) — phuryn/pm-skills | 描述用户情境、动机与预期 | 按需 |
| 4 | [interview-script](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/interview-script/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/interview-script) — phuryn/pm-skills | 准备访谈问题 | 默认 |
| 5 | [summarize-interview](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/summarize-interview/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/summarize-interview) — phuryn/pm-skills | 把访谈转成证据与洞察 | 默认 |
| 6 | [analyze-feature-requests](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/analyze-feature-requests/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/analyze-feature-requests) — phuryn/pm-skills | 归类与分析需求池 | 默认 |
| 7 | [prioritize-features](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/prioritize-features/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/prioritize-features) — phuryn/pm-skills | 安排需求优先级 | 默认 |
| 8 | [opportunity-solution-tree](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/opportunity-solution-tree/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/opportunity-solution-tree) — phuryn/pm-skills | 梳理机会、方案与实验 | 按需 |
| 9 | [customer-journey-map](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-market-research/skills/customer-journey-map/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/customer-journey-map) — phuryn/pm-skills | 整理用户旅程与触点 | 按需 |
| 10 | [user-personas](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-market-research/skills/user-personas/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/user-personas) — phuryn/pm-skills | 依据输入资料整理用户画像 | 按需 |
| 11 | [metrics-dashboard](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/metrics-dashboard/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/metrics-dashboard) — phuryn/pm-skills | 定义业务效果指标 | 默认 |
| 12 | [outcome-roadmap](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/outcome-roadmap/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/outcome-roadmap) — phuryn/pm-skills | 制作结果导向路线图 | 默认 |
| 13 | [pre-mortem](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/pre-mortem/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/pre-mortem) — phuryn/pm-skills | 提前识别失败原因 | 按需 |
| 14 | [test-scenarios](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/test-scenarios/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/test-scenarios) — phuryn/pm-skills | 把需求转成验证场景 | 默认 |
| 15 | [doc-coauthoring](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/doc-coauthoring/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/doc-coauthoring) — anthropics/skills | 协同整理和评审产品文档 | 按需 |
| 16 | [prd](https://github.com/github/awesome-copilot/blob/f25421d3f1b8b3bb217f78a7c0567cf7ec117cd8/skills/prd/SKILL.md) · [目录](https://www.skills.sh/github/awesome-copilot/prd) — github/awesome-copilot | 另一套 PRD 模板，替代而非叠加 | 备选 |

### 7.2 前端工程师（22 项）

建议交付：界面、组件、状态管理、接口联调、交互与自动化测试。

建议 MCP 工具视图：Nova UI Plus、YApi、Playwright、GitLab、Jira；CodeGraph 按需。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [vue-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-best-practices) — vuejs-ai/skills | Vue 3 与 Composition API | 默认 |
| 2 | [vue-router-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-router-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-router-best-practices) — vuejs-ai/skills | 路由、导航守卫与页面生命周期 | 默认 |
| 3 | [vue-pinia-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-pinia-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-pinia-best-practices) — vuejs-ai/skills | Pinia 状态管理 | 默认 |
| 4 | [vue-testing-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-testing-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-testing-best-practices) — vuejs-ai/skills | Vue 组件与端到端测试 | 默认 |
| 5 | [vue-debug-guides](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-debug-guides/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-debug-guides) — vuejs-ai/skills | Vue 响应式和运行时问题排查 | 按需 |
| 6 | [create-adaptable-composable](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/create-adaptable-composable/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/create-adaptable-composable) — vuejs-ai/skills | 可复用 Composable 设计 | 按需 |
| 7 | [vite](https://github.com/antfu/skills/blob/feb0f3aba6566426f12230e7fc7a10d97c1293bb/skills/vite/SKILL.md) · [目录](https://www.skills.sh/antfu/skills/vite) — antfu/skills | 构建、开发服务器与插件配置 | 默认 |
| 8 | [vitest](https://github.com/antfu/skills/blob/feb0f3aba6566426f12230e7fc7a10d97c1293bb/skills/vitest/SKILL.md) · [目录](https://www.skills.sh/antfu/skills/vitest) — antfu/skills | 单元测试、Mock 与覆盖率 | 默认 |
| 9 | [pnpm](https://github.com/antfu/skills/blob/feb0f3aba6566426f12230e7fc7a10d97c1293bb/skills/pnpm/SKILL.md) · [目录](https://www.skills.sh/antfu/skills/pnpm) — antfu/skills | 工作区、依赖与锁文件管理 | 默认 |
| 10 | [frontend-design](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/frontend-design/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/frontend-design) — anthropics/skills | 页面和组件视觉实现 | 默认 |
| 11 | [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/blob/063bee94c3f4df8453406c830b0a7df0f2860278/skills/react-best-practices/SKILL.md) · [目录](https://www.skills.sh/vercel-labs/agent-skills/vercel-react-best-practices) — vercel-labs/agent-skills | React 性能与最佳实践；React 项目启用 | 按栈 |
| 12 | [vercel-composition-patterns](https://github.com/vercel-labs/agent-skills/blob/063bee94c3f4df8453406c830b0a7df0f2860278/skills/composition-patterns/SKILL.md) · [目录](https://www.skills.sh/vercel-labs/agent-skills/vercel-composition-patterns) — vercel-labs/agent-skills | React 组件组合与复用 | 按栈 |
| 13 | [nextjs-developer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/nextjs-developer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/nextjs-developer) — Jeffallan/claude-skills | Next.js 全栈界面开发 | 按栈 |
| 14 | [typescript-pro](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/typescript-pro/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/typescript-pro) — Jeffallan/claude-skills | TypeScript 工程与类型设计 | 默认 |
| 15 | [typescript-advanced-types](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/javascript-typescript/skills/typescript-advanced-types/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/typescript-advanced-types) — wshobson/agents | 复杂类型与类型抽象 | 按需 |
| 16 | [tailwind-design-system](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/frontend-mobile-development/skills/tailwind-design-system/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/tailwind-design-system) — wshobson/agents | Tailwind 组件与设计变量 | 按栈 |
| 17 | [responsive-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/responsive-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/responsive-design) — wshobson/agents | 响应式布局与容器适配 | 默认 |
| 18 | [accessibility-compliance](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/accessibility-compliance/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/accessibility-compliance) — wshobson/agents | 键盘、语义和无障碍要求 | 默认 |
| 19 | [interaction-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/interaction-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/interaction-design) — wshobson/agents | 反馈、动效与交互细节 | 按需 |
| 20 | [playwright-expert](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/playwright-expert/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/playwright-expert) — Jeffallan/claude-skills | 浏览器 E2E 与稳定选择器 | 默认 |
| 21 | [javascript-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/javascript-typescript/skills/javascript-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/javascript-testing-patterns) — wshobson/agents | 前端测试分层与替身模式 | 按需 |
| 22 | [web-component-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/web-component-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/web-component-design) — wshobson/agents | 跨框架组件设计 | 按需 |

### 7.3 大前端工程师（前端 + Node.js）（20 项）

建议交付：前后端协同、BFF、Node 服务、接口契约与全链路测试。

建议 MCP 工具视图：继承前端工具视图，增加 dbhub、Wiki；数据库写操作单独约束。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [vue-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-best-practices) — vuejs-ai/skills | 前端基础；React 项目切换对应装配 | 默认 |
| 2 | [typescript-pro](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/typescript-pro/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/typescript-pro) — Jeffallan/claude-skills | 全链路 TypeScript 设计 | 默认 |
| 3 | [nodejs-backend-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/javascript-typescript/skills/nodejs-backend-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/nodejs-backend-patterns) — wshobson/agents | Node.js 分层、服务和中间件 | 默认 |
| 4 | [nestjs-expert](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/nestjs-expert/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/nestjs-expert) — Jeffallan/claude-skills | NestJS 模块、依赖注入与接口 | 按栈 |
| 5 | [api-design-principles](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/api-design-principles/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/api-design-principles) — wshobson/agents | REST 与 GraphQL 接口设计 | 默认 |
| 6 | [auth-implementation-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/auth-implementation-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/auth-implementation-patterns) — wshobson/agents | 认证、会话与授权实现 | 默认 |
| 7 | [error-handling-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/error-handling-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/error-handling-patterns) — wshobson/agents | 前后端错误分类和传播 | 默认 |
| 8 | [openapi-spec-generation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/documentation-generation/skills/openapi-spec-generation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/openapi-spec-generation) — wshobson/agents | 接口说明与代码保持一致 | 默认 |
| 9 | [postgresql-table-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/database-design/skills/postgresql-table-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/postgresql-table-design) — wshobson/agents | 数据表、约束和索引 | 默认 |
| 10 | [sql-optimization-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/sql-optimization-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/sql-optimization-patterns) — wshobson/agents | SQL 与执行计划优化 | 按需 |
| 11 | [monorepo-management](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/monorepo-management/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/monorepo-management) — wshobson/agents | 多包仓库结构与协作 | 默认 |
| 12 | [pnpm](https://github.com/antfu/skills/blob/feb0f3aba6566426f12230e7fc7a10d97c1293bb/skills/pnpm/SKILL.md) · [目录](https://www.skills.sh/antfu/skills/pnpm) — antfu/skills | 工作区依赖和离线安装 | 默认 |
| 13 | [javascript-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/javascript-typescript/skills/javascript-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/javascript-testing-patterns) — wshobson/agents | 服务与前端的单元测试 | 默认 |
| 14 | [e2e-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/e2e-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/e2e-testing-patterns) — wshobson/agents | 全链路测试分层 | 默认 |
| 15 | [websocket-engineer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/websocket-engineer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/websocket-engineer) — Jeffallan/claude-skills | 实时消息与连接管理 | 按需 |
| 16 | [graphql-architect](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/graphql-architect/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/graphql-architect) — Jeffallan/claude-skills | GraphQL Schema 与解析器 | 按需 |
| 17 | [cli-developer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/cli-developer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/cli-developer) — Jeffallan/claude-skills | 内部 CLI 与脚手架 | 按需 |
| 18 | [fullstack-guardian](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/fullstack-guardian/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/fullstack-guardian) — Jeffallan/claude-skills | 端到端功能与安全校验 | 按需 |
| 19 | [gitlab-ci-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/cicd-automation/skills/gitlab-ci-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/gitlab-ci-patterns) — wshobson/agents | 内网 GitLab 流水线 | 默认 |
| 20 | [dependency-upgrade](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/framework-migration/skills/dependency-upgrade/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/dependency-upgrade) — wshobson/agents | 依赖升级和兼容性排查 | 按需 |

### 7.4 后端工程师（Java / Python）（26 项）

建议交付：服务、API、领域逻辑、数据、鉴权、单测与部署说明。

建议 MCP 工具视图：YApi、dbhub、GitLab、Jira、Wiki、CodeGraph；按项目限制数据范围。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [java-springboot](https://github.com/github/awesome-copilot/blob/f25421d3f1b8b3bb217f78a7c0567cf7ec117cd8/skills/java-springboot/SKILL.md) · [目录](https://www.skills.sh/github/awesome-copilot/java-springboot) — github/awesome-copilot | Java 与 Spring Boot 开发规范 | 按栈 |
| 2 | [java-coding-standards](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/java-coding-standards/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/java-coding-standards) — affaan-m/ECC | Java 编码规范 | 按栈 |
| 3 | [springboot-patterns](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/springboot-patterns/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/springboot-patterns) — affaan-m/ECC | Spring 分层与服务实现 | 按栈 |
| 4 | [springboot-security](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/springboot-security/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/springboot-security) — affaan-m/ECC | Spring 安全与鉴权配置 | 按栈 |
| 5 | [springboot-tdd](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/springboot-tdd/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/springboot-tdd) — affaan-m/ECC | Spring 测试与 TDD | 按栈 |
| 6 | [jpa-patterns](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/jpa-patterns/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/jpa-patterns) — affaan-m/ECC | JPA 实体、事务与查询 | 按栈 |
| 7 | [java-architect](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/java-architect/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/java-architect) — Jeffallan/claude-skills | Java 架构与并发设计 | 按栈 |
| 8 | [python-pro](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/python-pro/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/python-pro) — Jeffallan/claude-skills | Python 类型、结构与异步实践 | 按栈 |
| 9 | [fastapi-expert](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/fastapi-expert/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/fastapi-expert) — Jeffallan/claude-skills | FastAPI 服务和校验 | 按栈 |
| 10 | [django-expert](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/django-expert/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/django-expert) — Jeffallan/claude-skills | Django 服务与 ORM | 按栈 |
| 11 | [async-python-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/async-python-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/async-python-patterns) — wshobson/agents | 异步、任务和并发 | 按栈 |
| 12 | [python-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/python-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/python-testing-patterns) — wshobson/agents | pytest 与测试替身 | 按栈 |
| 13 | [python-packaging](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/python-packaging/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/python-packaging) — wshobson/agents | Python 打包与依赖管理 | 按栈 |
| 14 | [python-performance-optimization](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/python-performance-optimization/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/python-performance-optimization) — wshobson/agents | Python 性能分析 | 按需 |
| 15 | [python-resilience](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/python-resilience/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/python-resilience) — wshobson/agents | 重试、超时与容错 | 按需 |
| 16 | [api-design-principles](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/api-design-principles/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/api-design-principles) — wshobson/agents | 公共 API 设计规则 | 默认 |
| 17 | [openapi-spec-generation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/documentation-generation/skills/openapi-spec-generation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/openapi-spec-generation) — wshobson/agents | OpenAPI 契约和接口文档 | 默认 |
| 18 | [postgresql-table-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/database-design/skills/postgresql-table-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/postgresql-table-design) — wshobson/agents | 表结构与约束 | 默认 |
| 19 | [supabase-postgres-best-practices](https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices/SKILL.md) · [目录](https://www.skills.sh/supabase/agent-skills/supabase-postgres-best-practices) — supabase/agent-skills | PostgreSQL 查询与连接优化 | 按需 |
| 20 | [sql-optimization-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/sql-optimization-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/sql-optimization-patterns) — wshobson/agents | SQL 性能与索引 | 默认 |
| 21 | [database-migration](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/framework-migration/skills/database-migration/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/database-migration) — wshobson/agents | 数据库结构变更与迁移 | 默认 |
| 22 | [auth-implementation-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/auth-implementation-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/auth-implementation-patterns) — wshobson/agents | 应用认证与授权 | 默认 |
| 23 | [secure-code-guardian](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/secure-code-guardian/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/secure-code-guardian) — Jeffallan/claude-skills | 安全编码检查 | 默认 |
| 24 | [microservices-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/microservices-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/microservices-patterns) — wshobson/agents | 微服务拆分与协同 | 按需 |
| 25 | [error-handling-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/error-handling-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/error-handling-patterns) — wshobson/agents | 错误、超时与可诊断性 | 默认 |
| 26 | [distributed-tracing](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/distributed-tracing/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/distributed-tracing) — wshobson/agents | 跨服务调用链追踪 | 按需 |

### 7.5 测试工程师（16 项）

建议交付：测试策略、用例、接口与 UI 自动化、缺陷复现和验收证据。

建议 MCP 工具视图：Playwright、YApi、Jira、dbhub、GitLab；测试账号与测试库隔离。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [test-master](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/test-master/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/test-master) — Jeffallan/claude-skills | 测试策略和覆盖设计 | 默认 |
| 2 | [test-scenarios](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/test-scenarios/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/test-scenarios) — phuryn/pm-skills | 需求到测试场景 | 默认 |
| 3 | [playwright-expert](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/playwright-expert/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/playwright-expert) — Jeffallan/claude-skills | 页面自动化和稳定性 | 默认 |
| 4 | [webapp-testing](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/webapp-testing/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/webapp-testing) — anthropics/skills | 本地 Web 验证与浏览器截图 | 按需 |
| 5 | [e2e-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/developer-essentials/skills/e2e-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/e2e-testing-patterns) — wshobson/agents | E2E 测试结构与维护 | 默认 |
| 6 | [javascript-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/javascript-typescript/skills/javascript-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/javascript-testing-patterns) — wshobson/agents | JavaScript 单元与集成测试 | 按栈 |
| 7 | [vue-testing-best-practices](https://github.com/vuejs-ai/skills/blob/c9d355ff23f654309dd02006be671859df0a134c/skills/vue-testing-best-practices/SKILL.md) · [目录](https://www.skills.sh/vuejs-ai/skills/vue-testing-best-practices) — vuejs-ai/skills | Vue 组件验证 | 按栈 |
| 8 | [vitest](https://github.com/antfu/skills/blob/feb0f3aba6566426f12230e7fc7a10d97c1293bb/skills/vitest/SKILL.md) · [目录](https://www.skills.sh/antfu/skills/vitest) — antfu/skills | 前端和 Node 单元测试 | 按栈 |
| 9 | [python-testing-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/python-development/skills/python-testing-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/python-testing-patterns) — wshobson/agents | Python 测试 | 按栈 |
| 10 | [systematic-debugging](https://github.com/obra/superpowers/blob/bb92a77741419a4ab5f06e711a283343f1ada0c3/skills/systematic-debugging/SKILL.md) · [目录](https://www.skills.sh/obra/superpowers/systematic-debugging) — obra/superpowers | 按证据复现和定位故障 | 默认 |
| 11 | [verification-before-completion](https://github.com/obra/superpowers/blob/bb92a77741419a4ab5f06e711a283343f1ada0c3/skills/verification-before-completion/SKILL.md) · [目录](https://www.skills.sh/obra/superpowers/verification-before-completion) — obra/superpowers | 完成前执行验证并保留证据 | 默认 |
| 12 | [screen-reader-testing](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/accessibility-compliance/skills/screen-reader-testing/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/screen-reader-testing) — wshobson/agents | 读屏与键盘测试 | 按需 |
| 13 | [wcag-audit-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/accessibility-compliance/skills/wcag-audit-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/wcag-audit-patterns) — wshobson/agents | 无障碍检查方法 | 按需 |
| 14 | [security-reviewer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/security-reviewer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/security-reviewer) — Jeffallan/claude-skills | 接口和代码安全评审 | 按需 |
| 15 | [chaos-engineer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/chaos-engineer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/chaos-engineer) — Jeffallan/claude-skills | 受控故障注入与恢复验证 | 按需 |
| 16 | [springboot-tdd](https://github.com/affaan-m/ECC/blob/b92f181b3b748d1abbc2afd94af6aa7d8c8fca29/skills/springboot-tdd/SKILL.md) · [目录](https://www.skills.sh/affaan-m/ecc/springboot-tdd) — affaan-m/ECC | Java 服务测试 | 按栈 |

### 7.6 UI / UE 设计师（16 项）

建议交付：设计规范、用户流程、组件和交互说明、可运行原型。

建议 MCP 工具视图：Nova UI Plus、Playwright、Wiki、Jira；公网 Figma 不作为内网前提。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [ui-design-system](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/product-team/skills/ui-design-system/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/ui-design-system) — alirezarezvani/claude-skills | 组件、视觉变量与交付规范 | 默认 |
| 2 | [ux-researcher-designer](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/product-team/skills/ux-researcher-designer/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/ux-researcher-designer) — alirezarezvani/claude-skills | 研究、用户旅程与交互方案 | 默认 |
| 3 | [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/7246805992a42b7bba37d4cac83b01416f0c6c44/.claude/skills/ui-ux-pro-max/SKILL.md) · [目录](https://www.skills.sh/nextlevelbuilder/ui-ux-pro-max-skill/ui-ux-pro-max) — nextlevelbuilder/ui-ux-pro-max-skill | 风格、排版、色彩与设计检索 | 默认 |
| 4 | [visual-design-foundations](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/visual-design-foundations/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/visual-design-foundations) — wshobson/agents | 视觉层级、字体与颜色 | 默认 |
| 5 | [design-system-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/design-system-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/design-system-patterns) — wshobson/agents | 设计系统与多主题组织 | 默认 |
| 6 | [interaction-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/interaction-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/interaction-design) — wshobson/agents | 动效、反馈与交互状态 | 默认 |
| 7 | [responsive-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/responsive-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/responsive-design) — wshobson/agents | 跨尺寸布局适配 | 默认 |
| 8 | [accessibility-compliance](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/accessibility-compliance/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/accessibility-compliance) — wshobson/agents | 可操作性与无障碍设计 | 默认 |
| 9 | [web-component-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/ui-design/skills/web-component-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/web-component-design) — wshobson/agents | 设计到组件 API 的对应 | 按需 |
| 10 | [frontend-design](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/frontend-design/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/frontend-design) — anthropics/skills | 把设计落成可运行界面 | 默认 |
| 11 | [canvas-design](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/canvas-design/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/canvas-design) — anthropics/skills | 静态视觉和版式输出 | 按需 |
| 12 | [theme-factory](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/theme-factory/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/theme-factory) — anthropics/skills | 主题配色与字体组合 | 按需 |
| 13 | [customer-journey-map](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-market-research/skills/customer-journey-map/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/customer-journey-map) — phuryn/pm-skills | 按业务资料整理用户旅程 | 按需 |
| 14 | [user-personas](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-market-research/skills/user-personas/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/user-personas) — phuryn/pm-skills | 按实际访谈定义用户画像 | 按需 |
| 15 | [interview-script](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-product-discovery/skills/interview-script/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/interview-script) — phuryn/pm-skills | 为可用性研究准备访谈 | 按需 |
| 16 | [tailwind-design-system](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/frontend-mobile-development/skills/tailwind-design-system/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/tailwind-design-system) — wshobson/agents | 前端设计规范落地 | 按栈 |

### 7.7 项目交付统筹（14 项）

建议交付：范围、排期、依赖、风险、里程碑、交付检查与状态沟通。

建议 MCP 工具视图：Jira、Wiki、GitLab、Memory；发版和修改工单不默认自动执行。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [senior-pm](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/project-management/skills/senior-pm/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/senior-pm) — alirezarezvani/claude-skills | 跨团队计划与风险管理 | 默认 |
| 2 | [scrum-master](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/project-management/skills/scrum-master/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/scrum-master) — alirezarezvani/claude-skills | 迭代节奏和阻塞处理 | 默认 |
| 3 | [jira-expert](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/project-management/skills/jira-expert/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/jira-expert) — alirezarezvani/claude-skills | Jira 工作项与项目协作 | 默认 |
| 4 | [confluence-expert](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/project-management/skills/confluence-expert/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/confluence-expert) — alirezarezvani/claude-skills | 项目文档与知识库 | 按需 |
| 5 | [team-communications](https://github.com/alirezarezvani/claude-skills/blob/19392f7a08264ed00486a251f5b2098321771f94/project-management/skills/team-communications/SKILL.md) · [目录](https://www.skills.sh/alirezarezvani/claude-skills/team-communications) — alirezarezvani/claude-skills | 团队沟通和汇报 | 默认 |
| 6 | [sprint-plan](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/sprint-plan/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/sprint-plan) — phuryn/pm-skills | 迭代范围、容量和目标 | 默认 |
| 7 | [stakeholder-map](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/stakeholder-map/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/stakeholder-map) — phuryn/pm-skills | 责任人和干系人关系 | 默认 |
| 8 | [pre-mortem](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/pre-mortem/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/pre-mortem) — phuryn/pm-skills | 交付前风险分析 | 默认 |
| 9 | [release-notes](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/release-notes/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/release-notes) — phuryn/pm-skills | 编写版本交付说明 | 默认 |
| 10 | [retro](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/retro/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/retro) — phuryn/pm-skills | 复盘问题与后续行动 | 默认 |
| 11 | [summarize-meeting](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/summarize-meeting/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/summarize-meeting) — phuryn/pm-skills | 会议纪要和行动项 | 默认 |
| 12 | [outcome-roadmap](https://github.com/phuryn/pm-skills/blob/c68487d721e419ec87af1ae6412a842978eab785/pm-execution/skills/outcome-roadmap/SKILL.md) · [目录](https://www.skills.sh/phuryn/pm-skills/outcome-roadmap) — phuryn/pm-skills | 成果导向的里程碑规划 | 按需 |
| 13 | [changelog-automation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/documentation-generation/skills/changelog-automation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/changelog-automation) — wshobson/agents | 从代码变更整理交付记录 | 按需 |
| 14 | [internal-comms](https://github.com/anthropics/skills/blob/dbd4588f9e1033efb41dad4bef2f7947c8993d44/skills/internal-comms/SKILL.md) · [目录](https://www.skills.sh/anthropics/skills/internal-comms) — anthropics/skills | 面向团队与管理者整理信息 | 按需 |

### 7.8 架构师（16 项）

建议交付：架构选型、接口与数据边界、ADR、风险、演进与技术评审。

建议 MCP 工具视图：CodeGraph、GitLab、Wiki、dbhub、YApi、Memory；优先只读分析。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [architecture-designer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/architecture-designer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/architecture-designer) — Jeffallan/claude-skills | 架构选型、约束和权衡 | 默认 |
| 2 | [architecture-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/architecture-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/architecture-patterns) — wshobson/agents | 分层、六边形与领域组织 | 默认 |
| 3 | [architecture-decision-records](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/documentation-generation/skills/architecture-decision-records/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/architecture-decision-records) — wshobson/agents | 保存架构决策和取舍 | 默认 |
| 4 | [microservices-architect](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/microservices-architect/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/microservices-architect) — Jeffallan/claude-skills | 服务划分与分布式设计 | 按需 |
| 5 | [api-design-principles](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/api-design-principles/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/api-design-principles) — wshobson/agents | 系统间接口设计 | 默认 |
| 6 | [postgresql-table-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/database-design/skills/postgresql-table-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/postgresql-table-design) — wshobson/agents | 数据结构与持久化约束 | 默认 |
| 7 | [cqrs-implementation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/cqrs-implementation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/cqrs-implementation) — wshobson/agents | 读写分离；仅必要系统采用 | 按需 |
| 8 | [saga-orchestration](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/backend-development/skills/saga-orchestration/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/saga-orchestration) — wshobson/agents | 跨服务事务与补偿 | 按需 |
| 9 | [stride-analysis-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/security-scanning/skills/stride-analysis-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/stride-analysis-patterns) — wshobson/agents | 架构安全威胁建模 | 默认 |
| 10 | [security-requirement-extraction](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/security-scanning/skills/security-requirement-extraction/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/security-requirement-extraction) — wshobson/agents | 从业务约束提取安全要求 | 默认 |
| 11 | [distributed-tracing](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/distributed-tracing/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/distributed-tracing) — wshobson/agents | 跨服务观测设计 | 按需 |
| 12 | [slo-implementation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/slo-implementation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/slo-implementation) — wshobson/agents | 可靠性指标与错误预算 | 默认 |
| 13 | [legacy-modernizer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/legacy-modernizer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/legacy-modernizer) — Jeffallan/claude-skills | 遗留系统演进与迁移 | 按需 |
| 14 | [database-optimizer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/database-optimizer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/database-optimizer) — Jeffallan/claude-skills | 数据层瓶颈分析 | 按需 |
| 15 | [mcp-developer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/mcp-developer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/mcp-developer) — Jeffallan/claude-skills | 企业工具集成的 MCP 设计 | 按需 |
| 16 | [rag-implementation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/llm-application-dev/skills/rag-implementation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/rag-implementation) — wshobson/agents | 企业知识检索设计 | 按需 |

### 7.9 运维工程师（18 项）

建议交付：部署、CI/CD、观测、故障响应、恢复说明与运维手册。

建议 MCP 工具视图：GitLab、Wiki、Jira、dbhub；生产 shell / 集群凭据必须按目标单独配置。

| # | Skill / 来源 | 在该岗位中的用途 | 装配建议 |
| --- | --- | --- | --- |
| 1 | [devops-engineer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/devops-engineer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/devops-engineer) — Jeffallan/claude-skills | 容器、部署和交付自动化 | 默认 |
| 2 | [sre-engineer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/sre-engineer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/sre-engineer) — Jeffallan/claude-skills | 可靠性和故障管理 | 默认 |
| 3 | [kubernetes-specialist](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/kubernetes-specialist/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/kubernetes-specialist) — Jeffallan/claude-skills | 集群和工作负载管理 | 按栈 |
| 4 | [terraform-engineer](https://github.com/Jeffallan/claude-skills/blob/1be15d8064f88fc25216442406d40add8fd23b53/skills/terraform-engineer/SKILL.md) · [目录](https://www.skills.sh/jeffallan/claude-skills/terraform-engineer) — Jeffallan/claude-skills | 基础设施即代码 | 按栈 |
| 5 | [gitlab-ci-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/cicd-automation/skills/gitlab-ci-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/gitlab-ci-patterns) — wshobson/agents | GitLab CI 配置与优化 | 默认 |
| 6 | [deployment-pipeline-design](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/cicd-automation/skills/deployment-pipeline-design/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/deployment-pipeline-design) — wshobson/agents | 发布、回退和环境隔离 | 默认 |
| 7 | [k8s-manifest-generator](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/kubernetes-operations/skills/k8s-manifest-generator/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/k8s-manifest-generator) — wshobson/agents | Kubernetes 资源清单 | 按栈 |
| 8 | [helm-chart-scaffolding](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/kubernetes-operations/skills/helm-chart-scaffolding/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/helm-chart-scaffolding) — wshobson/agents | Helm Chart 结构 | 按栈 |
| 9 | [k8s-security-policies](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/kubernetes-operations/skills/k8s-security-policies/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/k8s-security-policies) — wshobson/agents | 集群安全与访问限制 | 按栈 |
| 10 | [prometheus-configuration](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/prometheus-configuration/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/prometheus-configuration) — wshobson/agents | 采集、告警和指标配置 | 默认 |
| 11 | [grafana-dashboards](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/grafana-dashboards/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/grafana-dashboards) — wshobson/agents | 可观测性看板 | 默认 |
| 12 | [slo-implementation](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/observability-monitoring/skills/slo-implementation/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/slo-implementation) — wshobson/agents | 服务等级目标 | 默认 |
| 13 | [incident-runbook-templates](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/incident-response/skills/incident-runbook-templates/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/incident-runbook-templates) — wshobson/agents | 故障处置步骤和手册 | 默认 |
| 14 | [postmortem-writing](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/incident-response/skills/postmortem-writing/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/postmortem-writing) — wshobson/agents | 故障复盘与改进行动 | 默认 |
| 15 | [on-call-handoff-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/incident-response/skills/on-call-handoff-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/on-call-handoff-patterns) — wshobson/agents | 值班交接和上下文 | 按需 |
| 16 | [bash-defensive-patterns](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/shell-scripting/skills/bash-defensive-patterns/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/bash-defensive-patterns) — wshobson/agents | Linux Shell 防御性编程 | 按栈 |
| 17 | [secrets-management](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/cicd-automation/skills/secrets-management/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/secrets-management) — wshobson/agents | 密钥管理与轮换实践 | 默认 |
| 18 | [gitops-workflow](https://github.com/wshobson/agents/blob/46891e7e60da0e52baf1050b7b6391b64e84c6d9/plugins/kubernetes-operations/skills/gitops-workflow/SKILL.md) · [目录](https://www.skills.sh/wshobson/agents/gitops-workflow) — wshobson/agents | GitOps 交付方式 | 按需 |

## 8. 这些资源怎样带入内网才真正可用

### 8.1 先镜像资源，再关联角色

1. 按清单中的提交 SHA 获取上游仓库，在企业 GitLab 建镜像或受控派生仓库，保留作者、LICENSE、NOTICE 和修改说明。不要让内网用户安装时访问 skills.sh 或 GitHub。
2. 对每个条目保留完整目录和它引用的 `references/`、`scripts/`、`assets/`、模板；检查目录外引用与符号链接。多 Skill 仓库应为每个 Skill 记录独立子目录，不能“下载整个仓库但始终装第一个 SKILL.md”。
3. 为每个 Skill 建立稳定 Hub ID；Role 只引用该 ID 和约束/锁定版本。上游同名 Skill 来自不同仓库时，先用来源命名空间区分；确有必要同时安装的，还需处理 Harness 实际 Skill 名称冲突。
4. 增加对应 `deepseek-harness` 运行绑定、资源完整性校验与安装范围。安装后检查官方 Skill 服务是否发现它，并通过实际任务观察是否按需加载，而不只是“文件在硬盘上”。
5. 在有许可证或审计疑问的条目上先停用默认装配；看清原因、完成处理后再纳入企业默认。这里不引入管理员审核状态，只保留必要的技术与许可核对。
6. 先同步资源，再验证角色解析、固定版本和依赖，最后导入有效默认角色。不要发布引用不存在能力的空壳角色。

每个导入项至少记录：upstream repository、commit、原始子目录、Hub ID、企业版本、归档 SHA-256、许可位置、依赖镜像、Harness 适配变更、验收任务和结果。本次附带的 JSON 只记录来源锁定信息，**不是可以直接导入 Hub 的 CapabilityManifest 或 RoleProfile**。

### 8.2 需要特别适配的地方

| 来源 / 能力 | 需要做什么 |
| --- | --- |
| `phuryn/pm-skills` | 优先取各 `*/skills/<name>/`；原仓库 Claude 命令链不是 DeepSeek 已实现的工作流。调研输入改用内网 Wiki/Jira/访谈资料；禁止把“网页调研”变成无公网时的强制前提。`create-prd` 的审计 Warn 先查原因 |
| `vuejs-ai/skills` | 根据项目启用 Composition API 等规则；不要与旧项目 Options API 约束冲突。匹配 Vue、测试框架和路由版本 |
| `antfu/skills` | 当前内容涉及新版本 Vite/Vitest 等，必须对照内网项目现用版本；`pnpm` 方法不能覆盖企业固定 10.34.6 的部署选择 |
| Vercel React Skill | 复用 React 性能与组合规则；不把 Vercel 托管、部署或公网 CLI 当成企业前提 |
| `wshobson/agents` | 本清单取 `plugins/*/skills/*`，不把 Claude agent/command/plugin 元数据直接作为 Harness 可执行插件；保留 references，修正公网安装例子 |
| `Jeffallan/claude-skills` | 优先取单个 `skills/<name>/`；核对框架版本、工具指令、模型要求和审计结果。例子里的云服务不是必须采购或调用的依赖 |
| `affaan-m/ECC` | 取规范的 `skills/<name>/` 英文原目录或经过确认的中文版本，不误选 `docs/es` 等翻译目录。只取相关 Skill，不整套接入它的 hooks、记忆与编排系统；安全/TDD 示例必须按本项目版本验证 |
| `alirezarezvani/claude-skills` | 岗位知识可复用；Jira/Confluence 等调用要映射为现有内网 MCP。Wiki 不是 Confluence 时，`confluence-expert` 仅作可选方法参考，不作为默认必需 |
| `ui-ux-pro-max` | 当前 Skill 使用 `${CLAUDE_PLUGIN_ROOT}` 调用 Python，本地加载需要改成 Harness 可解析的资源路径，并携带数据、脚本和全部相对引用。字体、图片或预览不得隐式依赖公网 |
| Anthropic 设计/测试 Skill | 本次查到 frontend-design、webapp-testing、canvas-design、theme-factory、internal-comms 的目录许可为 Apache-2.0；仍需保留附件。`doc-coauthoring` 的独立许可本次未确认，暂作候选，不进入自动分发默认项 |
| `obra/superpowers` | 只复用明确选中的排错、验证方法；不要整套启用它对宿主工具与工作流的假设，不绕过官方会话、计划或权限机制 |
| Playwright / 测试类 | Skill 不是浏览器运行时。内网仍需浏览器、Playwright 依赖、测试站点白名单与测试账号；相关驱动提前准备 |
| 数据库、安全、部署类 | Skill 内容不能代替实际 ACL；连接账号、目标环境和允许写入范围单独约束。数据库迁移、故障注入、发版等操作不能因安装了 Skill 就自动执行 |

所有“按栈”条目都应在项目设置中显式选择。Spring Boot 2/3/4、Java 8/17/21、Pydantic 1/2、Tailwind 3/4 的规则可能不同，不依据热门程度自动升级用户项目。

### 8.3 默认角色的企业自定义补充

外部 Skill 解决通用方法，下面这些内容仍应由企业自己维护，不能期待从高星仓库直接得到：

- 产品：公司 PRD 模板、需求审批以外的正常协作流程、领域术语、验收样例和数据口径。
- 前端 / 大前端：Nova UI Plus 组件使用、内部脚手架、登录与菜单规范、接口封装、埋点和错误处理。
- 后端：Java/Python 版本、统一响应格式、日志、错误码、数据库规范、公司鉴权与代码生成约束。
- 测试：测试环境、测试数据、账号隔离、缺陷模板、回归范围和交付证据要求。
- UI/UE：公司设计变量、组件规范、图标/字体/品牌资产与无障碍最低要求。
- 交付统筹：里程碑、风险台账、发版检查单、交接模板与责任人信息。
- 架构：企业技术选型、服务边界、数据分级、ADR 模板与扩展规范。
- 运维：内网镜像、Runner、集群与服务目录、值班手册、备份恢复与诊断规范。

这些企业规则可作为少量共用 Skill 或岗位 Skill，由角色引用；不要把所有公司知识堆成一份始终加载的超长提示词。基础事实由 Wiki、Jira、GitLab、YApi 等 MCP 按需查询。

### 8.4 验收任务建议

| 角色 | 一个最小但有价值的验收任务 |
| --- | --- |
| 产品 | 从一组内网 Jira 需求与 Wiki 资料生成 PRD、用户故事和明确验收条件，检查引用与信息缺口 |
| 前端 | 读取 YApi 和 Nova UI Plus，实现一个有 loading/empty/error 状态的页面并提供测试 |
| 大前端 | 完成带鉴权的 BFF 接口和页面联调，检查接口契约、错误传播与测试 |
| 后端 | 按现用 Java 或 Python 框架增加接口、数据库变更、单测和接口文档，不擅自升级框架 |
| 测试 | 从用户故事生成测试场景，执行受控测试并保存失败截图、日志和缺陷复现步骤 |
| UI/UE | 使用企业设计资产交付页面规范与可运行原型，断开公网后验证字体、图标和交互 |
| 交付统筹 | 汇总实际工单、提交和测试证据，输出风险、阻塞、里程碑和交付检查单，不虚构完成率 |
| 架构 | 分析一个真实模块的调用与数据，提交 ADR、迁移步骤和风险，不默认改代码或拆微服务 |
| 运维 | 基于内网镜像与实际部署资料生成发布/回退/故障处置说明，先在隔离测试环境验证 |

## 9. 推荐实施顺序和完成定义

1. **MCP 初始化闭环**：企业默认清单、统一配置页、批量协调、用户移除覆盖、逐资源重试；用已知资源完成闭环，再把 GitLab/Wiki/CodeGraph 的准确元数据补齐。没有这一步，继续加角色不会解决基础安装和配置问题。
2. **资源与角色内容**：按本文来源镜像并适配 Skill；补交付统筹与运维默认模板；为全部角色增加职责、完成标准、技术栈选择和有效资源引用；保留克隆与用户自定义。
3. **团队配置可视化**：成员卡、任务表单、依赖多选、运行状态与成果入口；如确有价值再叠加 DAG 画布，复用同一数据与官方团队服务。
4. **内网验证**：无公网环境安装、配置、执行任务、断线重连、重启恢复、停用/移除/再安装、新增默认项、角色切换、团队任务与成果检查全部走通。

完成的标准是：普通用户无需手写 JSON、无需填写 Hub 地址/管理员 Token，能够选择项目和岗位，补齐自己业务账号所需字段后开始工作；高级用户仍可增加、替换、停用资源和保存自己的角色。不能用“按钮能点击”“文件下载成功”或“资源目录存在”代替 Agent 实际可用。

本文是实施依据和候选清单，以上新增功能仍需编码与验收；未把调研结果冒充为已实现。
