# Nova 企业 Agent 平台 Wiki

> 共享企业能力，保留个人配置，让岗位经验进入真实项目工作流。

这不是另一套聊天机器人说明书，而是 Nova Hub 与 Nova Agent 的产品、开发、使用和升级手册。`nova-harness` 是能力中心及共享引擎；**Nova Agent** 是基于 DeepSeek Harness 源码扩展的桌面工作台，其当前源码仓库和目录仍叫 `super-harness`。文档统一使用 Nova Agent 作为产品名，不代表已重命名 Git 仓库、包或程序标识。

**文档核对日期：2026-10-18。** 本文档描述本地源码快照，不代表已完成全部内网端到端验收，也不声称跟随官方最新版本。源码核对路径见每章末尾与[验收和边界](09-boundaries-and-acceptance.md)。

## 按你的身份开始

| 你是谁 | 推荐阅读顺序 | 读完能做什么 |
|---|---|---|
| 项目负责人 | [产品定位](04-desktop-product.md) → [验收边界](09-boundaries-and-acceptance.md) | 理解职责、安排目标环境验证 |
| 普通使用者 | [桌面使用](04-desktop-product.md) → [角色与团队](03-roles-and-teams.md) | 安装能力、配置账号、按岗位工作 |
| Hub 管理员 | [Hub 全景](01-hub-product.md) → [接入规范](02-capability-development.md) | 管来源、查同步、维护资源与角色 |
| 能力开发者 | [开发规范](02-capability-development.md) → [扩展决策](06-extension-playbook.md) | 开发 Skill、MCP、Plugin 与 Bundle |
| 平台开发与运维 | [协作架构](05-collaboration-architecture.md) → [迁移手册](07-upstream-migration.md) → [验收](09-boundaries-and-acceptance.md) | 定位问题、组织升级、避免数据串用 |

## 目录

1. [Nova Hub：产品体系、技术栈与所有页面](01-hub-product.md)
2. [能力开发与发布规范：Skill / MCP / Plugin / Bundle](02-capability-development.md)
3. [角色、自由组合与角色团队：定义到使用](03-roles-and-teams.md)
4. [Nova Agent：企业工作台定位与使用](04-desktop-product.md)
5. [两个仓库如何协作：请求、安装、配置与运行](05-collaboration-architecture.md)
6. [未来怎样扩展：原生插件还是修改源码](06-extension-playbook.md)
7. [官方版本升级：迁移、验证与回退](07-upstream-migration.md)
8. [已知边界、内网验收与证据索引](09-boundaries-and-acceptance.md)
9. [为什么有 Preset 还需要企业角色](10-role-vs-preset.md)

## 先统一六个概念

| 名词 | 大白话 | 不要误解成 |
|---|---|---|
| Skill | 给 Agent 的操作手册 | 天然有权限的可执行插件 |
| MCP | Agent 连接业务系统的工具接口 | 自动知道所有 Token 字段的安装器 |
| Plugin | 扩展 Harness 行为的运行模块 | 只负责一个页面，或任意 Claude 插件 |
| Bundle | 将插件和配置组织成安装组合 | 把文件压缩一下就能运行 |
| DSH Profile | 应用启动时的完整运行组合 | 岗位角色或租户身份 |
| Role | 岗位职责与企业能力配方 | 原生安全权限的替代品 |

## 架构图与离线阅读

- [打开可交互架构图](assets/platform-architecture.html)：可切换明暗、查看组件关系，所有资源本地交付。
- [打开离线网页 Wiki](site/index.html)：现已兼容进入统一学习站的 Nova 分区，搜索覆盖产品与实训。直接双击，不需要启动服务。
- 管理汇报资料已独立交付，不列入本手册正文、导航与全文搜索。
- Markdown 是内容原稿；统一学习站使用 Harness / VitePress 风格，不使用 CDN、在线字体或远程脚本。使用本次合并交付包，保留 learning-center、wiki、ai-engineering-playbook、reader-theme 目录关系；顶部切换是同一页内分区，不再跳两套站。
- 导入公司 Wiki 时按章节导入 Markdown；图片和 HTML 附件需要一起上传。平台不允许 HTML 时保留原稿表格和分步说明，并把架构图作为附件。不要直接粘贴整份网页源码。

## 怎样更新这套文档

正文和示例在本目录维护；两套文档的共享外观和交互统一在 `docs/reader-theme` 维护。不要编辑生成的网页或 tools 中的样式／脚本快照。开发环境已安装项目依赖后，在 `nova-harness` 根目录运行：

```powershell
node docs/wiki/tools/build-wiki.mjs
node docs/wiki/tools/check-wiki.mjs
pnpm exec tsx docs/wiki/tools/validate-examples.ts
```

网页在内网阅读不需要 Node 或 npm；只有重新生成、校验时才需要开发依赖。架构图由 Archify 生成，修改规范后应重新校验并生成新的交付版本，不直接改已验收 HTML。

## 阅读约定

> **现状**表示代码中已存在路径；**限制**表示当前不能承诺；**建议**表示今后设计，不是已经实现。示例使用虚构内网域名和空值，不包含真实密码。文中命令不会在你阅读时自动执行。
