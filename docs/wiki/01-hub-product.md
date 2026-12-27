# Nova Hub：企业能力中心的产品全景

> 让工具、知识和岗位经验从“每个人自己找、自己配”，变成“企业集中维护，桌面按需使用”。

## 1. 它是什么，为什么要建设

Nova Hub 是企业 Agent 能力目录和分发中心。它从 GitLab 与 npm 来源同步资源，统一版本、配置说明和运行绑定；为桌面与 CLI 提供搜索、详情、角色和解析接口。它不是大模型，不直接执行员工电脑上的 Agent，也不是现阶段完整的多租户 SaaS。

| 常见现状 | Hub 的处理方式 | 实际收益 |
|---|---|---|
| Skill 散落在个人仓库和聊天记录 | GitLab 统一发现、目录检索、README | 经验有入口、有维护者 |
| MCP 包名、版本、启动方式口口相传 | 版本与制品坐标、配置声明 | 减少错装和配置猜测 |
| 每位员工重复搭建同类工具 | 集中适配、桌面安装 | 维护者配一次，员工填个人值 |
| 岗位能力组合依赖个人记忆 | 企业角色、继承与解析 | 岗位经验可复用 |
| 内网不能访问公网依赖 | 私有源、可信地址、固定制品 | 可制定可验证的离线交付流程 |

收益是降低配置成本、统一接入方式、复用经验与改善版本可追踪性，不是保证 Agent 每次正确，也不是“安装了就替代业务审批与测试”。

## 2. 产品由什么组成

| 组成 | 主要职责 | 主要使用者 |
|---|---|---|
| Hub API | 目录、同步、角色、解析、清单校验、管理操作 | Desktop、CLI、Web |
| Hub Admin | 资源检索、详情、来源、角色、校验、审计页面 | 使用者、维护者 |
| Harness CLI | 搜索、安装/更新/移除、配置、状态与诊断等 | 开发者、脚本维护者 |
| 共享库 | 数据约定、依赖解析、下载校验、状态和秘密工具 | Hub 与 Desktop 开发者 |
| GitLab / npm / PostgreSQL | 原始资源、制品和公共元数据 | 运维与能力维护者 |

目录资源可以共享。员工安装记录和个人业务凭据主要在桌面本地，并没有一张中心“全公司已安装”记录直接供所有人共用。

## 3. 技术栈与目录

| 层 | 当前声明 | 为什么使用 |
|---|---|---|
| 工程 | TypeScript、ESM、pnpm 10.34.6 workspace | 类型约束、共享库、内网统一工具链 |
| 后端 | NestJS 11、Express、Swagger | Controller / Service / Module 分工，接口说明 |
| 数据 | Prisma 6 系列、PostgreSQL | 结构化持久化、唯一约束、事务 |
| 前端 | Vue 3.5、Composition API、Vue Router 4、Element Plus、Vite 7 | 页面组织、表单、构建 |
| 数据校验 | Zod、class-validator | 外部 JSON、请求、清单准入 |
| 文档渲染 | markdown-it | README 的安全展示能力 |
| 验证 | Vitest、TypeScript 检查 | 单元、集成与构建前检查 |
| 部署 | Docker Compose，可使用外部 PostgreSQL | Hub 服务与数据库分开运维 |

版本是 package.json 声明范围，准确依赖以锁文件为准，不等同于上游最新版本。Node 要满足当前仓库 engines；两个仓库要求可能不同，Desktop 使用的 Node 下限更高。

```text
apps/hub-api       中心 API
apps/hub-admin     Web 管理与检索
apps/cli           harness CLI
packages/contracts 统一数据校验
packages/core      角色合并、依赖与生命周期计算
packages/installer 制品下载、校验与本地准备
packages/source-*  npm / GitLab 来源适配
packages/secrets   密钥存储工具
prisma             数据模型、迁移和初始角色
manifests          部署、角色和 MCP 适配样例
```

## 4. 前端各路由能做什么

| 路由 | 页面与功能 | 功能意义与使用边界 |
|---|---|---|
| `/` | 跳转能力目录 | 默认从找能力开始 |
| `/catalog` | 搜索、类别/标签等筛选、能力卡片与分页 | 统一发现来源资源；不是员工本机安装清单 |
| `/catalog/:id` | README、版本、依赖、兼容信息、元数据和版本管理入口 | 先了解资源，再判断怎样安装；不填写个人 Jira/Wiki Token |
| `/overview` | 能力和来源概览、最近同步、健康信息等 | 观察目录服务是否工作；不是 Agent 实时会话监测大屏 |
| `/sources` | 查看/编辑已有来源、连通测试、单来源/分类/全量同步、同步历史 | 排查“上传了却搜不到”；来源编辑要求部署文件可写 |
| `/roles` | 编辑角色，选择必选/推荐/可选能力，校验与发布 | 维护企业能力配方；高级字段仍用 JSON，尚无完整新建向导 |
| `/manifests` | Capability / Role / Deployment YAML 或 JSON 的校验与预览 | 发布前发现格式错误；校验成功不等于已保存、已上传或运行兼容 |
| `/audit` | 最近管理操作记录，操作者与变更信息 | 追踪已有记录；不等于完整、可信的员工身份审计与全工具调用审计 |

资源详情的“元数据覆盖”只用于名称、描述、标签、维护者等允许字段，不是完整的 MCP 参数 Schema 编辑器。修改显示名称不会改变真实 npm 包名。旧状态列为数据库兼容保留，目录不再依赖审批状态决定发现资格。

## 5. 一份资源怎样进目录

1. 维护者将资源发到已配置来源：MCP 发布到私有 npm，Skill 或原生插件放 GitLab 对应扫描范围。
2. 来源适配器读取元数据，固定版本或 Git 提交，转换为统一 `Capability`。
3. Schema 校验，检查全局 ID 所有权，再更新主记录和版本记录。
4. 员工搜索时读取数据库目录，不在每次搜索时重新扫描整个 GitLab。
5. Desktop 获取声明，并在本机执行安装与加载。

> **不是上传即运行。** 上传后要同步；同步后要检查支持的 Runtime；安装后还可能需要个人配置、依赖与启动验证。

## 6. 数据与事务为什么这样划分

| 数据 | 保存内容 | 不应保存什么 |
|---|---|---|
| CatalogSource | 来源类型、扫描规则、凭据引用 | 明文来源 Token |
| Capability / CapabilityVersion | 能力信息、版本、制品、依赖、绑定 | 员工业务密码 |
| Role / RoleVersion | 岗位能力配方与版本 | 成员个人 Token |
| SyncRun / SyncItem | 同步进度、成功/失败 | 未脱敏敏感响应 |
| AdminAuditLog | 当前已有管理变更记录 | 冒充完整员工身份链 |

单能力的“主记录＋版本更新”在事务中完成，避免推荐版本更新到一半。整来源不是一个长事务：个别资源失败会产生部分成功结果，已提交资源不全部撤销。事务之外的网络和日志也不天然一起回滚。来源级会话锁与连接池存在待修正风险，见[验收与边界](09-boundaries-and-acceptance.md)。

## 7. 日常维护与排错

| 症状 | 优先检查 |
|---|---|
| GitLab 已提交，Hub 搜不到 | 来源 Group、入口、访问权限、是否同步、同步错误 |
| npm 发布后找不到 | scope、seedPackages/索引、准确包名、latest 元数据 |
| 能搜索但 Desktop 不可安装 | Runtime Binding、入口、版本兼容、部署安装引擎 |
| README 空 | 固定版本文件或 Registry 文档是否存在，来源凭据是否有效 |
| 角色选不到 | 角色与展示版本是否已发布，依赖是否完整 |
| 修改来源保存失败 | 配置文件权限；当前 external-pg Compose 将文件以 `:ro` 挂载 |

示例 Compose 的 Web 端口为 3210，API 为 3200，API 前缀 `/api/v1`，Swagger 在 `/api/docs`。这些是配置默认值，不代表任何环境已经启动。迁移服务属于 tools profile，应显式执行；不要把启动 API 等同于已执行数据库迁移。

## 8. 源码定位（按需查询，不要求先读）

| 内容 | 文件 |
|---|---|
| 路由清单 | `apps/hub-admin/src/router.ts` |
| 请求入口与全局设置 | `apps/hub-api/src/main.ts`、`app.module.ts` |
| 来源同步 | `apps/hub-api/src/sync/sync.service.ts` |
| 数据模型 | `prisma/schema.prisma` |
| 默认免登录 | `apps/hub-api/src/auth/auth.guard.ts` |
| 外部数据库部署 | `docker-compose.internal.external-pg.yml` |
