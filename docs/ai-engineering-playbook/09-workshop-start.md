# 09 · 实训入口：带着一个前后端项目走完整个交付过程

要直接从你们本次真实需求生成 specs、test-cases、状态与后续修订，请先读 [15：需求驱动开发](15-change-driven-development.md) 和 [16：成熟工具与 Skill](16-sdd-tdd-tools.md)。本章工程用于练习实现与测试机制，不是要求你先迁移到这套教学业务。

> 这次不再让你把几张原则表自己拼起来。下面以“企业工单协作中心”为同一个业务，前端、后端各走一遍真实工程流程，最后联调。项目完整源码、失败样本、规格、任务、MR 与检查命令全部随文档交付。

## 9.1 先认识这个项目，不是 todo

公司有 alpha、beta 两个项目空间。Alice 是 alpha 处理人，Bob 是 alpha 只读成员，Ivy 是 beta 处理人。用户要创建工单、按标题和状态搜索、分页、开始处理、完成工单，并能看到谁改过状态。

其中真正容易出事故的不是画一个表格，而是：旧搜索结果覆盖新搜索结果；网络失败后草稿丢了；重复提交创建两张单；两个操作员互相覆盖；只在页面禁用按钮，后台却没鉴权；一个项目看到了另一个项目的数据。

本项目故意把这些问题串起来，让你看到“AI 写代码”之外具体要做什么。

| 层 | 交付内容 | 为什么这样安排 |
|---|---|---|
| 前端项目 | Vue 3、TypeScript、Vite；筛选、表格、表单、分页、审计 | 对应企业中后台，不依赖额外 UI 库和在线资源 |
| 后端项目 | NestJS、TypeScript、Zod、真实 SQLite | 不用额外部署数据库也能验证持久化、条件更新与事务回滚 |
| 共同约定 | 类型、接口、错误码、状态机、幂等语义 | 前后端不各自猜业务 |
| 自动检查 | 前端 DOM／竞态、服务用例、真实 HTTP 集成 | 不靠截图或“AI 说完成”代替功能验证 |
| 演进材料 | 带缺陷旧代码＋同一验收 Red/Green＋已填写工单 | 可以按步骤练，而不是看一份最终答案 |

**范围说清楚**：这是可运行的工程实训项目，不是可直接部署公司的成熟工单产品。教学账号不是真实认证；Node 22 的 SQLite 会提示实验特性；SQLite 写事务不是 PostgreSQL 行锁；浏览器 E2E、SSO、备份、性能与生产发布仍需独立完成。

## 9.2 项目地图，你先看这个就够

```text
workshop/service-desk/
├─ web/
│  ├─ App.vue                     根组件，只组合工作台
│  └─ tickets/
│     ├─ TicketWorkbench.vue       组织页面、账号与审计
│     ├─ TicketFilters.vue         只编辑筛选条件
│     ├─ TicketList.vue            只展示结果、发出操作事件
│     ├─ TicketCreateForm.vue      管理草稿、校验、幂等键
│     ├─ PaginationFooter.vue      分页操作
│     ├─ useTickets.ts             查询、竞态、错误与写入状态
│     └─ api.ts                    HTTP 请求和错误翻译
├─ api/
│  ├─ app.ts                      Nest 路由、演示身份、依赖注入
│  ├─ ticket.service.ts           用例、校验、权限与事务组织
│  ├─ ticket.store.ts             SQL、连接与事务
│  └─ *.test.ts                   服务及真实 HTTP 测试
├─ shared/contracts.ts            类型与状态定义
├─ legacy/                        故意有缺陷的旧查询代码
├─ specs/                         已填写规格、任务、MR
├─ tools/verify-evolution.ts       同一验收验证旧错／新对
├─ pnpm-lock.yaml                 固定的独立项目依赖锁
└─ README.md                      启动、检查与环境边界
```

前端数据流：筛选栏发变化 → composable 请求 API → 只接纳最新响应 → 列表接收 props。按钮只发操作意图，后端决定用户是否有权及当前状态能不能改。

后端数据流：HTTP → 解析服务端身份 → 校验输入 → Service 组织事务 → Store 执行 SQL → 提交状态与审计 → 前端刷新。表格上的状态不是数据库真相，客户端带来的版本只是“我当时看到的版本”。

## 9.3 先运行，再学习每一步

先打开 [项目操作说明](workshop/service-desk/README.md)。解压后进入该目录，用 Node 22.20+、pnpm 10.34.6：

```powershell
# 有依赖源或已准备的离线 store 时安装；不要在 nova-harness 根目录执行。
pnpm install --ignore-workspace --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run verify:evolution
pnpm run build

# 两个终端分别运行
pnpm run dev:api
pnpm run dev:web
```

打开 `http://127.0.0.1:4317`。本机源码验证另外提供 `node tools/use-local-toolchain.mjs`，仅复用已安装依赖，不是通用离线安装器。源码压缩包不包含 node_modules；不能假定新机器离线安装天然成功。

## 9.4 一次迭代到底按什么顺序

| 阶段 | 你做什么 | Agent 做什么 | 本项目已经填好的产物 |
|---|---|---|---|
| 0 接手 | 跑基线，确认当前问题 | 只读定位入口与测试 | [接手记录](workshop/service-desk/specs/00-baseline.md) |
| 1 定义 | 确认验收和不做什么 | 整理疑问，不发明答案 | [需求规格](workshop/service-desk/specs/01-feature-spec.md) |
| 2 契约 | 前后端确认字段、错误与权限 | 生成接口样例和测试草案 | [接口约定](workshop/service-desk/specs/02-api-contract.md) |
| 3 前端 | 批准允许改的模块 | 实现筛选竞态、表单、状态 | [前端任务单](workshop/service-desk/specs/03-frontend-task.md) |
| 4 后端 | 确认租户、状态与事务策略 | 实现用例、持久化、负向测试 | [后端任务单](workshop/service-desk/specs/04-backend-task.md) |
| 5 审查 | 看 diff、断言与未验证项 | 汇总证据，不替你批准 | [已填写 MR](workshop/service-desk/specs/05-merge-request.md) |
| 6 联调发布 | 跑账号与并发场景，决定放行 | 收集日志、检查结果 | [联调验收](workshop/service-desk/specs/06-integration-release.md) |

接下来依次读 [前端逐步演进](10-frontend-workshop.md)、[后端逐步演进](11-backend-workshop.md)、[团队联调与发布](12-delivery-workshop.md)。这里的阶段是教学演进路径，不伪造 Git 历史或虚构当时的 commit；真正可运行的旧／新对照有两项，其余由任务单指导你在自己的副本练习。

## 9.5 你如何练，不要只把最终代码看一遍

第一遍：完整跑通，理解结果。第二遍：先读规格和测试，暂时不看 `useTickets.ts` 或 `ticket.service.ts`，让 Agent 根据已填写任务实现自己的答案。第三遍：把它的 diff 和本项目方案对比，解释为什么要用请求序号、版本号、事务和服务端身份。

建议复制出一个独立练习目录再初始化 Git。不要在当前脏工作区执行演练中的回滚，也不要为了练习覆盖真实项目。
