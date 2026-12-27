# Nova Agent × Vibe Coding · 统一学习中心

一套站点、一个全文搜索，包含两个分区：Nova Agent 讲企业平台如何工作，Vibe Coding 讲团队如何把 AI 用进真实工程交付。两者共用 Harness / VitePress 风格，不再来回跳两本独立网页。

## 怎么开始

| 你的目标 | 直接进入 |
|---|---|
| 我描述一次真实需求，让 AI 建规格/用例并长期维护 | [需求驱动工作流](../ai-engineering-playbook/15-change-driven-development.md)、[成熟工具选型](../ai-engineering-playbook/16-sdd-tdd-tools.md) |
| 理解平台、Hub、角色、工具、插件 | [Nova Agent 产品与开发](../wiki/README.md) |
| 跟着前后端项目实际练 | [实训入口](../ai-engineering-playbook/09-workshop-start.md) |
| 先学前端 | [Vue 项目演进](../ai-engineering-playbook/10-frontend-workshop.md) |
| 先学后端 | [Nest 项目演进](../ai-engineering-playbook/11-backend-workshop.md) |
| 组织团队做一张真需求 | [联调发布](../ai-engineering-playbook/12-delivery-workshop.md)、[可套流程](../ai-engineering-playbook/13-copyable-recipes.md) |

## 实训给你的具体东西

不是一个 todo 页面，而是企业工单协作中心：前端筛选、分页、表单、错误与冲突；后端租户隔离、幂等、版本流转、审计与事务。包含完整代码、两处真实 Red/Green 对照、已填写规格、任务单、MR 和验收单。源码是教学工程，生产身份、数据库、部署与性能有明确适配边界。

## 阅读与运行分开

双击本目录 `site/index.html` 即可离线阅读，搜索和主题不访问网络。前后端实训运行需要 Node 和项目依赖，按项目 README 准备；源码包不是所有依赖的离线安装包。

Nova 管理汇报已从主文档导航和搜索中移出，作为独立材料单独交付，不混在技术学习站里。
