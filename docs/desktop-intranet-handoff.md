# Harness 桌面内网交接

桌面完整功能、操作入口、源码／产物携带范围及逐项内网验收，统一记录在配套 `super-harness/docs/nova-intranet-acceptance.zh.md`。本文只列 Hub 侧配套操作，不复制另一份可能漂移的完成清单。

## 本次 Hub 配套变更

- 八份默认角色模板使用 DeepSeek Runtime 和已知 MCP ID；无发布审批规则。启动 seed 保留现有角色，缺失角色在资源完整前不自动发布。
- 桌面使用 `GET /api/v1/roles?view=published`，较新草稿不会遮住已发布版本。
- 角色解析返回继承后的 `optionalCapabilities`，团队据此把可选能力分配给所属成员，而不是扩大整个团队的工具权限。
- 显式发布支持 `expectedVersion`／`expectedChecksum`，最终更新也锁定校验和；同版本发布内容不可覆盖。
- 新增六个 MCP 声明、准确包名／bin 准备工具，以及整套角色 ID 映射迁移工具，均默认只校验。
- 六个 `E:/ai` MCP package.json 已写入 `novaHarness`；Jira 加 `env-only` 配置隔离。需要把这些修改一起合并进内网，再选择新版本发布；没有替你上传生产源。

## 部署配置

复制 [桌面内网部署示例](../manifests/deployments/desktop-intranet.example.yaml)，替换 Hub／GitLab／npm 地址、Group、私有索引、CA 及下载主机白名单。六个真实包名列在 `seedPackages`，`dbhub` 无 scope，单独匹配。请核对内网包名是否与外网 checkout 相同，不要把旧包坐标当成自动兼容。

免登录设置 `NOVA_HUB_AUTH_ENABLED=false`，不需要管理员审批；来源仓库认证和上传授权依然需要最小权限的专用账号。桌面使用 `NOVA_HUB_AUTH_MODE=none`；来源 `INTERNAL/GITLAB_SYNC_TOKEN` 和 `INTERNAL/NPM_TOKEN` 支持规范化环境名 `NOVA_SECRET_INTERNAL_GITLAB_SYNC_TOKEN`、`NOVA_SECRET_INTERNAL_NPM_TOKEN`。秘密由运行环境提供，不写进本文、部署 YAML 或包内容。

## MCP 适配与角色迁移

以下在 Hub 仓库执行；默认没有写操作：

```powershell
node --import tsx/esm scripts/prepare-mcp-manifest.ts --package E:/ai/yapi-mcp/package.json
node --import tsx/esm scripts/import-desktop-roles.ts --hub https://harness.example.internal/api/v1 --mapping E:/harness/deployment/role-id-map.json
```

核对全部资源已在 Hub 且有 DeepSeek 原生绑定后，角色迁移加 `--apply`。若已发布同版本内容不同，使用新的 `--version`；降级拒绝。映射示例 `{ "jira": "jira-mcp" }` 按真实能力 ID 填写。整图先验证、父角色先发布、逐项回执；部分成功不是整体事务，重复执行跳过相同发布版本。

GitLab、CodeGraph、Wiki MCP 的真实目录／包名／bin／协议未提供，仍是内网明确待补项目。六包准备声明可检查本地包，不读取账号、启动 MCP 或发布；真正的 tools/list／工具调用须在内网验收。新增 Playwright 声明按桌面本机 `@playwright/mcp@0.0.80` 核对，真实浏览器／私有发布仍待内网验证；不能把 npm 元数据检查当作浏览器可用。

未来 MCP 不必修改内置六包名单：新增 JSON 文件，外层写准确 `packageName`、可选精确 `packageVersion`，内层 `manifest` 为 novaHarness 声明。使用 `scripts/prepare-mcp-manifest.ts --package <实际package.json> --manifest <适配JSON>` 默认检查，`--apply` 才修改；原有不同声明拒绝覆盖。已验证示例位于 `manifests/mcp-adapters/playwright.json`。新包必须在私有源 seedPackages／静态索引中可发现，且 packagePatterns 允许，才能进入搜索。

模块开发、TS 源码／JS 制品、SDK、配置／秘密、MCP 引入以及 Agent 草稿创建到用户确认发布的闭环，由 `super-harness/docs/nova-capability-development.zh.md` 统一说明。没有自动执行任意草稿的构建沙箱，复杂源码先由作者构建测试再导入；Skill 不允许秘密参数。外网导入需许可／完整依赖与原生资产镜像，不能默认目标机运行 npx 向公网取包。

## 质量检查与增量启动

本次 Hub 全部本地测试通过 26 个文件、92 项；外网公共源测试未当作内网证据。新增脚本独立 TypeScript 项目位于 `scripts/tsconfig.json`。

```powershell
# TEMP/TMP 请事先设置为 E 盘目录。
node node_modules/typescript/bin/tsc --noEmit -p scripts/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit -p apps/hub-api/tsconfig.json
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-file-parallelism
# 仅 API 增量编译：进入 apps/hub-api 后执行，再用现有服务管理方式重启。
node ../../node_modules/tsup/dist/cli-default.js src/main.ts --format esm --sourcemap --out-dir dist --external @prisma/client
```

不要为带入新桌面角色重新 seed／覆盖已有内网数据库。保留数据库备份，按原来的 schema migration 流程应用已有变更；角色迁移用明确命令单独做。验收时记录每个真实包的精确版本／commit、配置结果、工具调用、升级／回滚、卸载及两个项目不同账户的隔离，不能只记录“下载成功”。
