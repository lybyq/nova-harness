# 当前边界、内网验收与证据索引

> 这一页用于明确承诺范围。它是本次源码核对快照，不是已经执行的内网验收报告。

## 1. 已有实现与不能扩大解释的地方

| 已有路径 | 不能因此承诺 |
|---|---|
| 目录和版本同步 | 所有上传资源都兼容 DSH |
| 本地安装与状态 | 全公司员工级多租户隔离已完成 |
| Windows DPAPI 企业配置 | 全部会话、官方凭据、缓存和业务数据都被加密 |
| 角色与工具范围 | 任意权限条件、审批和文件沙箱都已执行 |
| 团队、任务依赖、工作树 | 自动业务验收、无冲突或完整原子回滚 |
| 原生 Plugin / Bundle 加载 | 任意 Claude Plugin 可直接运行 |
| 离线元数据/制品缓存 | 从未下载资源、断开的模型或业务服务仍可用 |
| 已有管理审计 | 所有员工与工具动作都有可信不可抵赖身份审计 |

## 2. 源码中明确的待处理项

| 项目 | 当前事实 | 后续方向 |
|---|---|---|
| 来源锁 | session advisory lock 经两次根 Prisma 调用获取/释放，连接池不保证同连接；创建同步记录在 try/finally 之前 | 专用连接或有持有者/过期/续期的任务租约；不把网络同步塞成长事务 |
| 同步原子范围 | 资源事务与明细日志、整轮收尾分开 | 明确故障恢复和对账，不称全流程事务 |
| 乐观并发 | rowVersion 自增不自动拒绝旧写；角色部分检查不覆盖全部竞态 | 写入条件、冲突返回与并发测试 |
| 账号隔离 | key 包含 Hub/能力/可选项目，不含企业 tenantId/userId | 明确身份、ACL、数据归属与迁移 |
| 第三方适配 | 有外置文件准备包声明脚本，没有完整 Hub 在线外置 Schema 闭环 | 按准确包和版本维护外部声明，避免改上游 |
| 角色界面 | 有能力多选，高级 JSON，能力选项前 100 项 | 新建向导、全量搜索、版本交互 |
| 团队界面 | 成员表单已存在，依赖仍 JSON | 可视化图、状态与交付审查 |
| 角色与 Preset | 当前企业职责注入与原生 Preset 分开 | 映射原生机制，避免双配置和人设冲突 |
| 来源编辑 | 更新已有来源会写部署文件；示例 Compose 使用只读挂载 | 运维明确维护方式，不宣称页面总能保存 |
| npm 类型 | 当前来源适配器将包作为 MCP | 需要时补原生 Skill/Plugin 类型识别 |

## 3. 单人桌面分发最低要求

- 每位员工独立 DSH_HOME 与 HARNESS_DESKTOP_RESOURCE_HOME，不分发开发者的个人数据与秘密。
- 默认 MCP 清单全部替换成真实 Hub ID；不要让多个环境指向同一可写运行数据根。
- 业务账号为个人或受控服务身份，远端系统落实最小权限；角色提示词不替代 ACL。
- 确认 Hub、模型、GitLab/npm、业务地址、证书和所有依赖在内网可达。
- 免登录 Hub 只在明确网络和使用范围下运行；目前不是生产员工认证系统。
- 真正多人共享 Host 前必须另做身份隔离设计，不能只按 workspace 分键。

## 4. 内网验收表（留给目标环境填写）

| 编号 | 操作 | 预期 | 实际/证据 |
|---|---|---|---|
| H01 | 检查 Hub 健康、目录与 README | 明确成功或错误，无伪空列表 | 待内网填写 |
| H02 | 同步 npm 与多 Skill GitLab | ID、版本、入口、来源准确 | 待内网填写 |
| H03 | 同源并发同步 | 不重入、无遗留锁；当前需先处理已知风险 | 待修正与验收 |
| D01 | 干净机器启动安装包 | 无开发机目录依赖 | 待内网填写 |
| D02 | 两台电脑分别安装 Wiki | 安装和个人参数各自独立 | 待内网填写 |
| D03 | 缺 Token / 错 Token / 正确 Token | 待配置、失败、真实可调用分别展示 | 待内网填写 |
| D04 | 更新、停用、移除、重启 | 不虚报 active，不复活明确移除项 | 待内网填写 |
| D05 | 两个项目配置不同账号/存储 | 项目值及实例不串用 | 待内网填写 |
| R01 | 多角色解析并应用 | 仍一个 Agent，职责下次消息生效 | 待内网填写 |
| R02 | 启动前端/测试团队 | 独立成员、清楚任务与部分失败 | 待内网填写 |
| P01 | 原生 Plugin 和 Bundle | 注册/清理正确，重启要求准确 | 待内网填写 |
| P02 | Claude Plugin 目录项 | 未适配时不伪装兼容并执行 | 待内网填写 |
| O01 | 断开公网运行 | 不隐式下载外部依赖 | 待内网填写 |
| O02 | 升级与数据回退演练 | 新旧程序配匹配快照，可解释失败 | 待内网填写 |

建议记录：操作者、机器/OS、程序与 Hub 版本、能力版本、测试时间、操作、预期、实际、脱敏日志。截图不要包含 Token；团队产物与测试记录一起留档。

## 5. 本次源码证据索引

以下为仓库相对路径，不需要读者自己翻完源码才能使用文档；它们供维护者复核。

| 仓库 | 路径 | 支撑内容 |
|---|---|---|
| nova-harness | `apps/hub-admin/src/router.ts` 与 `views/*` | 真实前端页面 |
| nova-harness | `apps/hub-api/src/main.ts`、`auth/auth.guard.ts` | 前缀、Swagger、默认免登录 |
| nova-harness | `sync/sync.service.ts`、`prisma/schema.prisma` | 来源锁、资源事务、存储模型 |
| nova-harness | `packages/source-npm/src/npm-source.ts` | npm 类型与字段读取 |
| nova-harness | `packages/source-gitlab/src/*` | GitLab Skill/Plugin 发现 |
| nova-harness | `roles/roles.service.ts`、`resolve/resolve.service.ts` | 角色版本、解析 |
| nova-harness | `scripts/prepare-mcp-manifest.ts`、`prisma/seed.ts` | 适配脚本、非覆盖种子 |
| Nova Agent 源码目录 | `apps/nova-enterprise/src/index.ts`、`lifecycle.ts` | 本机路由和安装记录 |
| Nova Agent 源码目录 | `runtime-provider.ts`、`credential-protection.ts`、`workspace.ts` | 加载、加密与项目身份 |
| Nova Agent 源码目录 | `role-runtime.ts`、`role-access.ts`、`team-settings.ts` | 职责、能力范围、团队 |
| Nova Agent 源码目录 | `resource-drafts.ts`、`publication.ts` | 草稿、发布限制 |
| Nova Agent 源码目录 | `packages/preset/*`、`packages/bundle/*`、`packages/boot/app-boot` | 官方 Preset、Bundle、Profile |

Hub API 子目录路径在表中省略共同前缀时，位于 `apps/hub-api/src`。Nova Agent 当前源码根目录仍为 `E:/ai/super-harness`，文档品牌变更未更名仓库或包。

## 6. 本次文档交付验证

阅读版构建脚本与静态检查检查导航、Markdown 本地链接、内容完整性、无外部加载依赖；样例校验使用当前共享 Schema；网页交互与屏幕布局另行进行浏览器验证。具体执行结果由交付时生成的验收记录说明，不能将本页的预期清单当作测试通过。
