# Capability Manifest

GitLab 仓库根目录可放置 `nova.manifest.yaml`。最少声明 `metadata.id/displayName/description`；Hub 不维护审核状态，发布同步后直接进入目录。缺少声明时仍可发现条目，但实际安装需要有效入口、Runtime 绑定与配置声明；技术校验失败会给出明确错误，不转入“待审核”。

Skill 必须包含带 `name`、`description` frontmatter 的 `SKILL.md`；Plugin 必须包含 `.claude-plugin/plugin.json` 且 `name` 非空；npm MCP 的 `package.json` 必须提供 `bin` 和配置字段（默认 `novaHarness`）。版本可声明 dependencies、conflicts、secrets、configuration、healthChecks 和 `runtimeBindings.claude-code`。

Git Tag 使用 SemVer；没有 Tag 时固定到默认分支 Commit SHA 并生成 `0.0.0-<sha>`。安装器校验 npm SRI、可选 SHA-256、Manifest checksum、解压路径、文件数与展开大小。

GitLab 声明示例（每个发布 Tag 都应包含该文件和有效入口）：

```yaml
metadata:
  id: corp-review-skill
  displayName: 企业代码审查
  description: 内网代码审查流程
riskLevel: medium
dependencies:
  - id: corp-gitlab-mcp
    range: ^1.0.0
runtimeBindings:
  claude-code:
    type: skill
```

GitLab 的依赖、冲突和运行时绑定按每个 Tag 的固定 Commit 读取，摘要与下载归档保持一致。`manifestPath` 可在来源配置中自定义；归档 URL 使用配置的 `baseUrl` 和 `apiPath`。

npm 的 `novaHarness` 使用相同的根级声明字段，`id/displayName/description` 直接放在 `novaHarness` 中。适配器请求完整 JSON Packument，保留每个版本的 `dependencies/conflicts/runtimeBindings`，以及推荐版本的 `secrets/configuration/riskLevel`。这些 `dependencies` 指 Nova 能力依赖；Node.js 包依赖仍写在 `package.json.dependencies`。

目前 `healthChecks` 的发现映射和运行时绑定中自定义启动参数仍不完整；不要只凭文档声明判断它们已生效。详见 [内网链路审查](internal-chain-audit.md)。
