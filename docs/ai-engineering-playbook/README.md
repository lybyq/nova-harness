# 团队 AI 工程化实战手册

> 不让团队“更快地产生代码”，而让团队“更可靠地交付业务变化”。

本手册独立于 Nova 产品方案。适用于已有 Git 仓库、多人长期维护的业务系统，也覆盖复杂单体、微服务、前后端协作和内网环境。调研日期：2026-10-18。

## 先把你自己的真实需求交给 Agent

你不需要先套一个教学系统。直接描述本次需求/模块，让 Agent 读已有源码，形成规格、测试用例和任务草稿，确认后再实现。

1. [15：一次需求如何形成 spec、test-cases 与状态](15-change-driven-development.md)：含可复制指令、修订规则、长期接手和完整目录。
2. [16：成熟 SDD/TDD 工具与 Skill 选型](16-sdd-tdd-tools.md)：OpenSpec、Spec Kit、Superpowers 的分工与内网边界。
3. [便携启动包](starter/change-workflow/README.md)：团队薄 Skill、配置样例、已填写的采购列表需求草案。
4. [17：两套官方工具包的使用](17-two-sdd-toolkit-packages.md)：OpenSpec 与 Spec Kit 分别安装、试用与接入 Nova Agent。

下面的前后端项目用来理解测试与实现细节；它不代替你们真实项目的需求驱动工作流。

## 再跟着项目练一遍

原有 01～08 章保留作为方法参考；想直接开始，请按下面顺序，不必先通读理论。

1. [09：启动企业工单协作中心](09-workshop-start.md)，认识前后端与项目材料。
2. [10：Vue 前端逐步演进](10-frontend-workshop.md)，从乱序 Bug 到表单、分页、冲突处理。
3. [11：Nest 后端逐步演进](11-backend-workshop.md)，把权限、SQL、版本与真实事务串起来。
4. [12：团队联调、MR 与发布](12-delivery-workshop.md)，照场景验收而非只看页面。
5. [13：六套可复制流程](13-copyable-recipes.md)，直接替换你们的业务任务。
6. [14：搬到真实老项目](14-first-real-project.md)，按前五天行动表做一张真需求。

完整 [项目源码与启动说明](workshop/service-desk/README.md)、[已填写规格](workshop/service-desk/specs/01-feature-spec.md)、[前端任务](workshop/service-desk/specs/03-frontend-task.md)、[后端任务](workshop/service-desk/specs/04-backend-task.md)、[MR 示例](workshop/service-desk/specs/05-merge-request.md) 都可下载，不再只有空白模板。

## 先回答：是不是 SDD＋TDD？

**方向对，但不完整。** SDD 把“要做成什么”说清楚，TDD 让关键行为有可执行的检验；它们还要放进 Git 协作、契约管理、独立评审、受信 CI、权限控制和发布观测的闭环。

```text
业务问题 → 小规格与验收条件 → 隔离任务 → AI 辅助实现
         → 自动验证 → 人工评审 → 受控发布 → 真实结果反馈
```

“凭感觉让 AI 一直改到能演示”，适合低风险探索；不能直接成为长期业务项目的交付制度。原型可以快，进入正式分支之前必须补齐相应证据。不要为了实施 AI 同时重写架构、更换 Git 流程、引入一堆新平台。

## 明天就这样开始

选一个已有负责人、可以本地运行、影响范围明确的模块，比如“订单取消增加幂等性”，不要用核心交易系统整体重构做起点。

| 时间 | 你组织谁 | 具体做什么 | 当天留下什么 |
|---|---|---|---|
| 上午 9:30 | 模块负责人＋产品＋测试，30 分钟 | 确认当前行为、验收条件、不改什么、风险 | 一张 Issue＋一份小规格 |
| 上午 10:00 | 开发负责人 | 在干净基线运行现有检查；记录原有失败 | 基线记录、可复现命令 |
| 上午 11:00 | 开发＋测试 | 给关键旧行为加保护测试；明确允许改的文件 | 任务单＋第一条会失败的验收测试 |
| 下午 | 开发使用 Agent | 一个任务、一个分支、一个工作目录，小步改动 | 小 MR、测试证据、回退说明 |
| 收工前 | 独立 Reviewer | 对照验收与实际代码审查，不只读 AI 总结 | 合并决定；未完成则留下交接记录 |

这里的时间、人数、阈值都是**建议起点**，不是大厂统一标准。人少可以一人兼多职，但核心变更仍需要独立审查；没有第二个人时，不能假称“独立评审已完成”。

## 阅读路径

| 你现在最关心 | 直接看 |
|---|---|
| 公开大厂经验到底是什么，不要空话 | [01 方法与证据](01-method-and-evidence.md) |
| 老项目没有测试、耦合重，怎么插进去 | [02 存量与大型项目](02-brownfield-and-scale.md) |
| 多人、多 Agent、Git、MR、CI 怎么管 | [03 Git 与质量门禁](03-git-and-ci.md) |
| 给我一个从需求到测试到代码的例子 | [04 SDD＋TDD 实战](04-sdd-tdd-example.md) |
| 产品、开发、测试、跨团队怎么协作 | [05 团队运行机制](05-team-operating-model.md) |
| 公司还应该建设什么、AI 产品怎么做 | [06 AI 基础设施与产品](06-ai-foundations-and-products.md) |
| 我怎么推动实施，怎么向领导汇报 | [07 实施路线与验收](07-rollout-and-measurement.md) |
| 来源、概念、常见误区 | [08 来源与问答](08-sources-and-faq.md) |

## 附带的材料怎么用

- [离线图解](assets/delivery.html)：整个交付闭环；可以切换明暗、缩放。
- [模板目录](templates/README.md)：规格、Agent 任务单、MR、交接、契约、ADR、团队复盘和 GitLab 示例。
- [可运行示例](examples/order-cancel/README.md)：仅需 Node.js 22 或更高版本，不下载依赖，演示真正的 Red → Green。
- [AI 产品评测示例](examples/agent-eval/README.md)：验证真实工具结果，故意拦住“说成功其实没成功”的输出。
- [验证记录](VERIFICATION.md)：本交付实际跑过什么、没有替你的业务项目做什么。

统一入口是 `learning-center/site/index.html`；本目录的 `site/index.html` 也兼容进入同一站的实训分区。阅读不需要 Node、网络或服务器。Markdown 和模板是原稿；运行项目需要 Node 与依赖。主站使用 Harness / VitePress 风格，统一导航和全文搜索；请保留完整合并包目录关系。重新构建需要仓库现有 markdown-it 与共享主题；阅读无需重建。

## 先约法三章

1. AI 是工程助手，不是需求批准人、权限系统、代码 Owner 或生产发布负责人。
2. 一次性把所有 MCP 权限打开，不等于高效；只读工具与写生产数据的工具必须分级。
3. 这份手册提供实施材料，不表示你的 GitLab、CI、组织权限已经自动配置。示例不是生产框架，不承诺零缺陷或固定提效百分比。
