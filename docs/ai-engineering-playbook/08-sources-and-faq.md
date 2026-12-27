# 08 · 来源、边界和常见问题

## 8.1 官方／原始来源索引

调研日期 2026-10-18。下面链接只在你主动打开时联网；本地阅读器不访问它们。厂商页面会更新，采购或配置前要核对内网实际版本、许可证与功能。手册中的角色分工、风险级别、时间安排、模板与 demo 是本次综合设计，不是这些机构的内部原样制度。

| 编号 | 来源 | 在本手册中的用途 |
|---|---|---|
| S01 | [GitHub：Spec-driven development，2025-09-02](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/) | 规格、计划、任务与已有系统增量 |
| S02 | [Kiro：Specs](https://kiro.dev/docs/specs/) | 需求／缺陷、设计、任务工件；调研时页面更新 2026-10-15 |
| S03 | [Anthropic：Claude Code best practices](https://code.claude.com/docs/en/best-practices) | 探索、明确上下文、给出可运行验证 |
| S04 | [Google DORA：2025 report](https://dora.dev/research/2025/dora-report/) | AI 与组织能力，不将相关性当因果 |
| S05 | [DORA：Working in small batches](https://dora.dev/capabilities/working-in-small-batches/) | 小批次、快速反馈 |
| S06 | [GitLab：Protected branches](https://docs.gitlab.com/user/project/repository/branches/protected/) | 禁直推、合并权限与规则核对 |
| S07 | [GitLab：Approval rules](https://docs.gitlab.com/user/project/merge_requests/approvals/rules/) | 评审边界与版本／套餐差异 |
| S08 | [GitLab：Merged results pipelines](https://docs.gitlab.com/ci/pipelines/merged_results_pipelines/) | 验证实际合并组合；调研时 Premium／Ultimate |
| S09 | [GitLab：Merge trains](https://docs.gitlab.com/ci/pipelines/merge_trains/) | 合并队列集成；调研时 Premium／Ultimate |
| S10 | [Anthropic：Demystifying evals for AI agents，2026-01-09](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | 真实结果、轨迹、评分器与回归 |
| S11 | [Anthropic：Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | 长任务保存进展、增量工作、可恢复环境 |
| S12 | [Google Cloud：A developer's guide to production-ready AI agents](https://cloud.google.com/blog/products/ai-machine-learning/a-devs-guide-to-production-ready-ai-agents) | 测试、分阶段发布、生产运营 |
| S13 | [METR：2026-02-24 follow-up](https://metr.org/blog/2026-02-24-uplift-update/) | 提效测量与选择偏差，不外推旧模型结论 |

这些是公开资料，不是对上述企业内部流程的审计。没有使用匿名营销文章作为核心论据，也没有以“某大厂都这样”替代你们自己的适配与试点。

## 8.2 大白话词典

| 词 | 意思 | 不是什么 |
|---|---|---|
| SDD | 先把本次要达到的条件说清楚，再据此实现和验收 | 必须采购的产品，或写超长文档 |
| TDD | 先写能暴露缺失行为的测试，最小实现，再重构 | 写代码后随便补几个测试就宣称先测 |
| 特征测试 | 记录准备改动的旧行为，防误伤 | 把历史 Bug 一律奉为正确 |
| 契约测试 | 核对接口提供方和消费方对请求、响应、事件的一致理解 | 只对一份过期 Mock 测试 |
| Worktree | 同一 Git 仓库的独立文件工作目录 | 进程、网络、凭证、数据库的安全隔离 |
| 受信 CI | 门禁与凭证由受控配置执行，作者不能自行绕过 | 把一份 YAML 放仓库就自动安全 |
| Harness | 约束和驱动 Agent 工作、验证与恢复的运行外壳 | 仅仅是一个聊天 UI |
| Eval | 反复检查 AI 在特定任务、数据与权限下的实际效果 | 模型自评“我完成得很好” |
| Outbox | 业务变更与待发送事件同事务保存，再可靠重试发送 | 无条件端到端恰好一次消息 |
| 灰度 | 先在受控范围观察真实结果，再逐步放开 | 无监控、无回退的随机上线 |

## 8.3 你可能会继续问的几个问题

### 一定要用 Spec Kit 或 Kiro 吗？

不一定。它们提供方法与工具实现，你们可以先用 Git 管理的 Markdown、现有 Issue 和 CI 建立同样的工件闭环。是否引入工具取决于重复成本、内网可用性、许可证和团队习惯，而不是名字先进。

### Prompt、Skill、Agent、MCP 越多越好吗？

不。任务清楚、上下文准确、工具权限可控、结果能验证更重要。重复流程适合做 Skill；访问系统适合做受控工具；UI 集成适合插件。多 Agent 是处理可分解并行任务的方法，不是团队成熟度指标。

### AI 写测试，还是自己证明自己？

如果测试和实现一起自由生成、无人核对，确实有这个风险。所以验收由业务／测试／Owner 约定，断言需要审查，安全与契约有独立测试，统一门禁不能由任务随意降低。AI 可以产出测试，不应独占验收标准。

### 老项目没有 CI，还能开始吗？

可以先在一个模块建立可复现的本地命令、行为基线和人工评审，同时补最小 CI。不能因为没有 CI 就让 AI 直推主干。也不必等全库治理完才做第一张可控变更。

### 我需要把整个源码、数据库都交给模型吗？

不需要也不应该。按任务检索、脱敏、最小授权；明确模型部署地点、数据去向与审计政策。离线模型也不自动解决本地工具误操作和跨用户泄露。

### 这份方案会不会增加负担？

会有初始投入，但按风险裁剪。普通展示修复不要求完整架构文档；涉及身份、数据和交易必须更严。模板服务于减少来回沟通，不应变成人人填十张表。每两周删除无用要求，保留能降低失败或等待的步骤。

### 怎么判断已经企业化，而不是一个个人工具？

不看插件数量，而看：人员变化是否还能复现；权限是否可验证；变更是否可追溯；失败是否可恢复；质量是否有独立证据；资产是否有人维护。能稳定回答这些，才有可持续的团队能力。
