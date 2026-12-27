# Hub 免审批发布与配置

## 发布和使用

Skill/Plugin 推送到已配置的内网 GitLab 来源，MCP 包发布到已配置的 npm 私有源；来源同步成功后直接进入 Hub 目录与插件市场，不需要管理员审核或批准。Hub 默认免登录；部署地址由管理员统一提供，桌面用户无需填写 Hub API 地址或令牌。

列表、卡片、详情、筛选器与元数据编辑均不再使用目录状态。推荐版本只是版本选择提示，不表示审核通过。技术校验失败会返回错误，不产生待审核条目。当前桌面插件已接通搜索与配置，尚未接通真实下载/安装/加载，不能把配置保存或目录可见等同于已安装。

能力需要账号或参数时，在桌面 **AI Hub → 搜索能力 → 配置** 填写界面化表单。表单由 configuration/secrets 声明生成；密钥通过官方 Host 凭据服务保存，不回传 Hub。无配置项的能力无需填写。GitLab/npm 来源凭据和各 MCP 的 Jira/Wiki 等业务凭据互不替代。

Hub 能力详情页默认打开 README，概览抽屉也显示文档。只读接口 GET /api/v1/capabilities/:id/readme 通过后台来源凭据读取：GitLab 尝试 README.md、README.MD、readme.md、README.zh-CN.md、README.zh.md 和 README，固定展示提交缺失时回退 HEAD 并标注实际引用；npm 尝试版本 README 后回退 Registry 包级 README（不冒充固定版本）。Registry 未返回文档时明确显示缺失，不把通用安装说明当作能力文档，也不为读取文档安装 npm 包。权限失败或服务不可达显示重试入口，不影响能力的其他详情标签。

文档以 Markdown 展示标题、列表、表格与代码块；原始 HTML 转义，危险链接禁用，外部链接隔离 opener，远程图片只显示文字说明以避免自动请求任意外网。文档独立于 Catalog 分页返回，展示最多 256000 个字符，截断会明确提示。快速切换能力或关闭文档会取消前端旧请求，不展示上一个能力的延迟响应。

## 保留的技术校验

- 固定版本、Commit SHA、Manifest checksum、npm SRI、可选 SHA-256、下载主机白名单与归档路径保护。
- Runtime 兼容绑定、依赖冲突检查、MCP 必填配置与凭据校验。
- 工具运行时权限、来源同步结果、安装进度、健康检查和脱敏审计；这些不是能力发布审批。
- 本地目录 `--allow-untrusted` 显式信任；不把任意本地代码自动视为来自企业 Hub。

## 带入已有内网环境

1. 同时带入 `nova-harness` 的公共契约、来源映射、Core、CLI、Hub API、管理端更新，以及 `super-harness/apps/nova-enterprise` 的 Host 与 Client 更新。不要只替换 UI。
2. 对已有数据库执行项目的 `prisma:migrate`（先配置目标 DATABASE_URL），应用 `20261011090000_catalog_without_review`。迁移只把新行默认值改为 ACTIVE，不删除或改写已有记录。Prisma 中 status 和 CapabilityStatus 仅为旧数据库兼容保留，不再参与业务筛选、发布或安装。
3. 删除部署文件中的 `trust.allowUnreviewed`、`trust.requireApprovalAt`，以及脚本中的 `NOVA_APPROVE_HIGH_RISK`。旧部署字段会被契约剥离，不再生效；旧 capability.status（包括 needs-review/disabled）也不会阻止解析和安装。真正已软删除的能力或版本仍不会复活。
4. 客户端不再依赖返回字段 status，不再发送 Catalog status 查询参数；CLI 不再支持 `search --status`。旧的管理员 status 覆盖会被剥离，不会重新建立审批。
5. 重启 Hub，刷新管理端并重启桌面插件后检查目录：GET /api/v1/catalog 的每项 data 不含 status，详情与列表无状态标签；同步结果仍可见。内网真实 GitLab/npm 的同步与真实制品安装需在目标网络验证，本机样例不代表内网资产已经接入。

免登录与免审批只适用于有可信网络边界的部署，不要将开放写接口直接暴露到公网。
