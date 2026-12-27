# 12 · 团队实战：从前后端分工到一张可发布的 MR

## 12.1 用两天带团队走一次

| 时段 | 人 | 实际动作 | 可交接结果 |
|---|---|---|---|
| 第一天上午 | 产品＋前后端＋QA | 填 TICKET-101 规格，决定租户、状态、冲突与非目标 | 01-feature-spec、02-api-contract |
| 第一天下午 | 前端 | API 替身开发，乱序与表单测试 | 小前端 MR，标明联调未完成 |
| 第一天下午 | 后端 | SQLite 用例与 HTTP，负向与事务验证 | 小后端 MR、稳定契约 |
| 第二天上午 | 集成负责人＋双方 | 固定两个 commit，连接实际 API | 联调表逐项执行 |
| 第二天下午 | Reviewer＋QA | 看断言／diff，补缺口，决定是否可发布 | 证据、待办、回退与下一步 |

这是建议日程，不承诺任何团队两天做完。关键是每段有可检查产物，不把“继续优化”当任务。

## 12.2 分支和目录怎么分，给你能照着用的结构

在独立练习仓库里先做真实本地初始提交，记录基线；下面分支名是演示，不会在你的真实仓库自动执行：

```powershell
git status --short
git worktree add -b codex/TICKET-101-fe ../ticket-fe HEAD
git worktree add -b codex/TICKET-101-be ../ticket-be HEAD
```

前端写 web，后端写 api；shared 契约由双方确认后指定一人改。不要两边同时升锁文件和重写配置。每个工作树有独立端口与测试数据库；本例默认端口相同，所以多个实例同时演示必须先分配端口并同步代理配置，不能直接撞在 4317／4318。

提交不是自动授权：Agent 完成后你先审查，再决定真实 git add／commit／push 范围。不要把教学“可提交状态”理解为允许 Agent 顺手推公司主干。

## 12.3 联调不是前端能打开页面就完成

按场景走：Alice 在 alpha 创建 → Bob 看得到但不能改 → Ivy 在 beta 看不到 → Alice 与另一个 Alice 窗口使用同一版本更新 → 一方冲突 → 查看审计只有一条成功变更。

再人为制造失败：API 停止、错误输入、快速切筛选、切账号、审计写失败。观察业务状态，不只看响应文字。教学数据不会发真实消息；不要对真实 Jira／数据库做故障试验。

完整可打印表是 [联调与发布检查单](workshop/service-desk/specs/06-integration-release.md)。表里没有预先勾选，是因为目标浏览器和内网身份要由你实际验收。

## 12.4 一张 MR 应该是什么样

[已填写 MR](workshop/service-desk/specs/05-merge-request.md) 已把具体变更、非目标、AC→证据、未验范围、回退和 Reviewer 问题写好。你只需要替换真实任务、commit、结果，不再对着空表不知道填什么。

合并前问 Agent：

```text
请以 Reviewer 视角对照规格审查，不改代码。
先看实际 diff 和测试，再给结论。
重点找跨租户 SELECT、更新条件缺 version、事务使用别的连接、前端自动覆盖重试。
每项发现给出代码位置、触发条件、用户影响和验证建议。
没有发现也列出未检查范围；不能因为测试通过就宣布没有风险。
```

AI 评审是辅助，不代替模块 Owner。作者和其助手不能自己批准关键变更。

## 12.5 CI 就跑真实项目检查

本实训可用以下 job 结构，镜像先由管理员提供内部 Node 22.20+ 版本。依赖准备也必须走你们内部源／store：

```yaml
image: "$WORKSHOP_NODE_IMAGE"
stages: [verify]
verify_ticket:
  stage: verify
  script:
    - pnpm install --ignore-workspace --frozen-lockfile
    - pnpm run typecheck
    - pnpm test
    - pnpm run verify:evolution
    - pnpm run build
```

这是可适配 job 片段，不是已部署 CI。Runner 要允许本机随机端口做 HTTP 测试，不能带生产凭证；主干规则、审批、受信模板仍按团队流程配置。不要把只跑 demo 的 job 放到真实业务仓库后，宣称业务质量门禁完成。

## 12.6 发布到公司测试环境前，还差哪些

本机演示与测试环境部署分开：替换教学身份、接真实租户授权、决定数据库、迁移、配置同源反向代理、TLS、日志、监控、备份与恢复。前端 `dist/web` 和后端 `dist/api` 是两个部署产物；不能只拷前端就自动出现 API。

发布用已经检查的候选制品。记录代码版本、锁文件、构建环境、数据库迁移、负责人和回退路径。观察错误率、409 比例、请求时长和审计失败。业务数据结构变了，回滚程序不等于数据也回滚。
