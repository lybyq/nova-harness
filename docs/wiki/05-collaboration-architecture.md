# Hub 与 Desktop：一条能力链怎样真正运行

> 两个后端，不同职责：中心管说明和目录，本机 Host 管个人安装与执行接入。

## 1. 总体架构

[打开平台架构图](assets/platform-architecture.html)。图中 GitLab/npm 是资源来源，PostgreSQL 保存公共元数据，个人本地存储由桌面 Host 管理。图表示调用关系，不表示已完成租户安全边界或所有故障原子回滚。

![Nova Hub 与 Nova Agent 的组件和调用关系](assets/platform-architecture.visual-check.2048x1320.light.png)

| 中心 Hub | 本机 Host | 官方 Harness |
|---|---|---|
| 同步来源、查询目录、解析角色 | 下载校验、个人参数、加载协调 | Agent / Session / 工具 / Skill / 插件生命周期 |
| `/api/v1/*` | `/api/nova-hub/*` | 官方服务与扩展点 |
| 公司部署的一套服务 | 每份桌面环境自己的实例 | 被复用的运行基座 |

## 2. 来源到数据库

1. `SyncService` 按来源调用 npm 或 GitLab 适配器。
2. npm 读取准确包版本、tarball、完整性信息和配置声明；GitLab 固定提交和入口，读取清单与标签。
3. 统一为 Capability，Schema 校验后检查 ID 所有权。
4. 单资源事务内更新主记录、推荐状态和版本，事务级能力 ID 锁协调同 ID 写入。
5. 成功/失败写同步明细，整轮汇总；只有逐项无失败时处理本轮缺失的旧条目。

重复同步不会不断创建重复能力/同版本记录，但同步历史、更新时间和计数仍会变化。整来源不是一个事务；日志在资源事务之外。来源级会话锁存在连接池风险，不把“用了锁”宣传成已完成可靠分布式调度。

## 3. 搜索到界面

1. React 面板 `invoke('catalog?...')` 请求当前 Host。
2. Host 校验参数，用 HubClient 请求中心 `/api/v1/catalog/search`。
3. 中心 Controller → Service → Prisma 查询，返回公共能力信息。
4. Host 从当前作用域生命周期管理器读取本地安装状态，合并后返回界面。

教学示意，不是可直接复制的完整模块：

```text
中心项 = { id: wiki, name: 企业知识库, version: 1.2.0 }
本机项 = { id: wiki, enabled: true, activation: active }
页面项 = 中心说明 + 当前本机状态
```

因此张三与李四可以看到相同目录，但已安装状态和 Token 不会仅因为中心地址相同就成为一条共享记录。同一 Host 和同一数据目录却不具备员工登录身份级自动隔离。

## 4. 点击安装后的顺序

| 步骤 | 模块 | 失败时怎样理解 |
|---|---|---|
| 解析变更 | CapabilityManager | 版本无解、依赖冲突则不继续 |
| 准备制品 | ArtifactInstaller | 可信源、完整性、路径、入口校验失败则拒绝 |
| 检查可重载 | lifecycle.requireIdle | 会话工作中不能静默换工具 |
| 关闭旧实例 | runtimeProvider | 清理失败要显式报告 |
| 协调新实例 | reconcile | 缺参保留待配置；其他错误尝试恢复旧实例 |
| 保存目标状态 | 官方凭据记录接口 | 失败尝试恢复旧运行状态，恢复失败另行报告 |

手动变更整体受当前管理器串行队列和本地资源锁协调。默认 MCP bootstrap 是另一条逐项处理路径，保留失败记录并允许明确重试，不应等同于手动单次变更全部成功。缓存下载不等于运行激活；重启也不会直接复用旧的 active 文字当证据。

## 5. 配置从表单怎样进入 MCP

1. Host 读取 Hub 的 `configuration/secrets` 定义。
2. 返回脱敏表单：字段、说明、公开值、已配置密钥键名，而不是旧秘密明文。
3. 用户提交 `values` 与 `secrets` 两个分区；Host 重新用权威定义校验，不接受客户端自定规则。
4. 当前企业配置按 Hub 地址、能力 ID、可选项目 ID 分键保存；Windows 部署可用 DPAPI。
5. `mcpConfiguration` 解析运行绑定，选择包内 bin/本地入口，将变量替换为启动参数、env 或 HTTP headers。
6. 官方 MCP Client 启动进程或连接服务，握手、发现工具并注册到官方工具体系。

工具 inputSchema 是调用参数，不是启动 env 清单。远端 HTTP MCP 的服务必须自己已运行；本地 npm 包的依赖也必须在可信内网源可获得。秘密传给 MCP 后，MCP 自己仍要遵守日志和存储规范。

## 6. Skill、Plugin 和 Bundle 运行路径

| 类型 | 具体接法 | 关键约束 |
|---|---|---|
| Skill | 官方 FileSystemSkillProvider | 当前拒绝秘密；按 Agent 范围过滤发现与读取 |
| MCP | 官方 dsh-mcp-client | 成功连接后发现工具；stdio/Streamable HTTP |
| Host Plugin | 导入已验证入口，通过 Cordis Fiber 加载 | 可信代码、用户级，卸载需清理 |
| Bundle | 官方 Plugin Manager 安装、配置、启用 | 应用结果可能 restart-required |

Hub 中 `plugin` 只是目录类别，真正怎样加载要检查原生包结构。客户端扩展不能用普通 Host import 代替官方构建和 Loader 流程。整个企业扩展不修改 Agent Loop。

## 7. 角色进入当前上下文

中心 Resolve 读取已发布角色、展开继承、合并覆盖、解析依赖与版本，返回计划。Host 不信任前端提交的一份“已解析结果”，应用时重新获取并解析。准备必需能力并确认 active 后，设置企业能力范围，再调用官方 `agent.inject` 加入带来源信息的职责消息。

团队还要逐成员解析独立计划、创建共享任务、调用官方 spawnTeammate。它不是 PostgreSQL 事务，成员创建和 Git 工作树失败需要展示实际已发生结果。角色说明是模型上下文，不代替工具执行器或业务系统权限。

## 8. 参数存储、包缓存、业务数据分开看

| 数据 | 当前归属 | 隔离注意 |
|---|---|---|
| 公共目录/角色 | 中心 PG | 默认没有完整租户/员工 ACL |
| 安装清单/模板 | 当前官方凭据 Provider 记录 | 同一数据目录可能共享 |
| 企业配置 | Host 配置记录，按资源分区 | DPAPI 不等于全盘加密 |
| 包文件 | resourceHome 的不可变 Store | 不是 MCP 的业务数据库 |
| MCP 受管数据 | `runtime-data/user或workspace/能力ID` | 没有员工 ID；目录必须个人独立 |
| 聊天/Session | 官方会话机制 | 企业角色不是会话访问授权系统 |

## 9. 生成能力到发布的闭环

当前有 `harness_prepare_resource`：Agent 将文本保存为草稿，不执行也不直接发布。用户在 AI Hub 的开发与发布中检查，Host 校验清单、文件和目标，再明确写入批准来源，随后同步并安装验证。`allowPublishing` 是部署开关，不是管理员审批流；用户确认不等于代码安全审计通过。

## 10. 源码地图

| 流程 | Hub 路径 | Desktop 路径 |
|---|---|---|
| 目录与版本 | `apps/hub-api/src/catalog` | `src/hub-client.ts`、`src/index.ts` |
| 来源整合 | `packages/source-npm`、`source-gitlab` | — |
| 共享引擎 | `packages/core`、`installer`、`contracts` | `src/capability-engine.ts` 加载打包引擎 |
| 本地生命周期 | — | `src/lifecycle.ts`、`runtime-provider.ts` |
| 配置 | 公开字段在 Capability | `catalog.ts`、`credential-protection.ts` |
| 角色与团队 | `roles`、`resolve` | `role-runtime.ts`、`role-access.ts` |
| 作者闭环 | 来源同步和目录 | `resource-drafts.ts`、`publication.ts` |

上述 Desktop 路径均相对 `super-harness/apps/nova-enterprise`。数据库事务和锁的职责不能扩展到文件、npm 发布和进程启动，故障设计应针对每个持久化或外部动作分别验证。
