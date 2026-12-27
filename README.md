# Harness Hub

Harness Hub 是面向内网 Agent 能力的发现、角色组合、安装、资源配置与诊断入口。仓库采用可移植的 Deployment Profile：切换另一套内网时，不修改业务代码，只替换 Hub、GitLab、npm、网络、信任和 Runtime 配置。CLI 可执行命令为 `harness`；新部署默认生成 DeepSeek 资源清单，由 super-harness 桌面 Provider 接入加载。

GitLab/npm 发布同步后直接进入目录，不设审批流程，也不展示待审核、已审核、实验性、停用等能力状态。旧数据兼容、内网迁移及配置边界见 [免审批发布与配置说明](docs/hub-direct-publication.md)。

能力详情默认读取来源 README 并渲染 Markdown：GitLab 优先固定提交，npm 优先版本文档再回退包级文档；缺失和读取错误分别提示，支持重新读取。不向浏览器提供来源凭据。

## 工作设计与场景交付

从[图形化配置](apps/hub-api/GRAPH-GUIDE.md)了解角色、场景和团队。按[四类业务场景与实践定制](apps/hub-api/PRACTICE-GUIDE.md)配置产品、前端、后端和测试的 SDD、TDD、AIDD，编写入口技能并核对派单证据。模型配置与重排限制见[会话规划](apps/hub-api/AI-PLANNING.md)。

## 已落地的可运行闭环

- GitLab Group 与 npm Registry 真实适配器，支持分页、嵌套 Group、Manifest 缺失降级、重试、Token 引用和静态 npm 索引。
- NestJS Hub API：Catalog、Role、Resolve、Sync、Manifest 校验、Claude Marketplace、Swagger，以及可配置的 Bearer 认证（默认开放访问）。
- PostgreSQL/Prisma 模型、首个迁移和可编辑的 7 类角色 Seed。
- Vue 3 + Element Plus 管理端：开放访问的 Registry 风格 Dashboard、全局搜索、Catalog/版本/兼容性、来源同步、Role、Manifest 与审计治理，并完成桌面/移动端响应式适配。
- CLI：Hub、Catalog、能力、角色、项目、Desired/Actual/Plan/Apply、七层 Doctor、Secret、Runtime、日志/审计、导入导出、缓存、补全和 Revision/回滚完整闭环。
- Core：角色继承/覆盖、依赖拓扑、Semver 解析、冲突检测、Desired/Actual/Plan。
- Installer：固定版本制品下载、主机白名单、SRI/SHA-256、归档路径保护、npm 生产依赖、原子 Store、进程锁、Revision Journal 和失败回滚。
- Claude Code Adapter：Integrated/Isolated、MCP、Skill、Plugin Marketplace、Agent、Permission、CLAUDE.md 字段级合并，保留用户非托管配置。
- Windows DPAPI 与 AES-256-GCM Secret Store、无明文 Lock/Revision、Store 内容摘要、本地目录显式信任。
- Compose Mock GitLab/npm/MCP 环境，可在没有内网 Token 时跑真实下载和协议 E2E。

## 环境

- Node.js >= 20.18
- pnpm 10.34.6（最低 10.26，使用项目构建脚本白名单）
- PostgreSQL 17（本机可用 Docker Compose 启动）

### Windows 内网离线启动

Windows x64 解包到可写的短路径，确认包含 `scripts\install-offline.ps1`、`scripts\templates\pnpm.cmd` 和 `.offline`。在这份全新源码根目录使用 Windows PowerShell 5.1 或 PowerShell 7 执行下列命令。随包工具链提供 Node 和 pnpm，无需全局安装或 Corepack。

```powershell
.\scripts\install-offline.ps1
$pnpm = (Resolve-Path .\.offline\toolchain\pnpm.cmd).Path
& $pnpm --version
```

首次安装用 Windows `tar.exe` 展开 `.offline\pnpm-store.tar`，校验后启用 `.offline\pnpm-store\v10\files` 和 `v10\index`，两者已有内容时直接复用。脚本固定 pnpm 10.34.6，执行 `install --offline --frozen-lockfile --ignore-scripts`、`prisma:generate` 和 `build`。启动器按自身位置查找 `toolchain\node\bin\node.exe`、`toolchain\pnpm\node_modules\pnpm\bin\pnpm.cjs` 及 `assets\prisma` 下的查询引擎和迁移引擎，设置 `PRISMA_QUERY_ENGINE_LIBRARY`、`PRISMA_SCHEMA_ENGINE_BINARY`，供当前命令和子进程使用。

如果源码已有 `node_modules`，脚本会停止以保护现有开发环境。成功后再次使用只需在新终端重新设置 `$pnpm` 和服务环境变量。首次安装失败时检查缺包、归档完整性、可用空间与锁文件，使用全新源码和完整材料重试，保留 `--offline`。不要将 `.offline`、生成的目录或凭据提交到代码仓库。

旧版分开交付的材料目录包含 `toolchain\node\node.exe`、`toolchain\pnpm\bin\pnpm.cjs`、`assets\prisma` 和 `pnpm-store`，可指定路径。

```powershell
& D:\hub-transfer\workspace\scripts\install-offline.ps1 -MaterialsDirectory D:\hub-transfer -WorkspaceDirectory D:\hub-transfer\workspace
Set-Location D:\hub-transfer\workspace
$pnpm = (Resolve-Path D:\hub-transfer\toolchain\pnpm.cmd).Path
```

构建不会迁移数据库、导入角色或启动服务。下例用于本机联调，先准备独立的 PostgreSQL 开发库，由密钥管理工具注入 `DATABASE_URL`。先核对 `manifests\deployments\internal.offline.yaml` 的 Hub、GitLab 和 npm 地址。已有数据库先备份并按变更流程审核迁移。

```powershell
if (!$env:DATABASE_URL) { throw '请配置独立开发库的 DATABASE_URL' }
$env:NOVA_DEPLOYMENT_CONFIG = (Resolve-Path .\manifests\deployments\internal.offline.yaml).Path
$env:NOVA_HUB_HOST = '127.0.0.1'
$env:NOVA_HUB_PROXY = 'http://127.0.0.1:3200'
& $pnpm prisma:migrate
if ($LASTEXITCODE) { throw '迁移失败，停止初始化' }
& $pnpm practices:install
if ($LASTEXITCODE) { throw '实践技能登记失败，停止启动' }
& $pnpm dev
```

打开 [Hub 管理端](http://127.0.0.1:3210/design) 或 [API 健康检查](http://127.0.0.1:3200/api/v1/health)。`practices:install` 仅登记实践技能。需要可编辑的演示角色、四个场景和联合交付团队时，另开终端进入源码根目录，按[演示工程说明](apps/hub-admin/README.md#可选演示工程)配置可选管理令牌。以下第一条导入命令仅创建草稿，检查后再执行最后一条发布命令。

```powershell
$pnpm = (Resolve-Path .\.offline\toolchain\pnpm.cmd).Path
& $pnpm exec node apps/hub-admin/scripts/seed-practice-demo.mjs --hub http://127.0.0.1:3200
# 检查通过且确定要发布后，单独执行
& $pnpm exec node apps/hub-admin/scripts/seed-practice-demo.mjs --hub http://127.0.0.1:3200 --publish
```

生产环境应开启鉴权并限制服务访问。离线材料覆盖 Windows 本地安装与构建，数据库、业务系统、内网权限以及派单执行环境由部署方提供。更多部署方式见[离线交付说明](docs/hub-offline-delivery.md)。

### 已配置依赖源的开发环境

```powershell
cd E:\ai\nova-harness
pnpm install
Copy-Item .env.example .env
docker compose up -d --build
```

开发运行：

```powershell
$env:DATABASE_URL='postgresql://nova:nova@localhost:5432/nova_harness?schema=public'
$env:NOVA_DEPLOYMENT_CONFIG='E:\ai\nova-harness\manifests\deployments\mock-host.yaml'
$env:NOVA_HUB_AUTH_ENABLED='false'
pnpm --filter @nova-cbb/hub-api dev
pnpm --filter @nova-cbb/hub-admin dev
```

Hub API 默认在 `http://localhost:3200/api/v1`，Swagger 在 `http://localhost:3200/api/docs`；管理端默认在 `http://localhost:3210`。默认不要求登录或 Token；需要认证时设置 `NOVA_HUB_AUTH_ENABLED=true` 并通过 `NOVA_HUB_DEV_TOKEN`（或生产网关/OIDC）提供凭据。

## CLI 示例

```powershell
$config='E:\ai\nova-harness\manifests\deployments\mock-host.yaml'
node apps/cli/dist/main.js --config $config config validate
node apps/cli/dist/main.js --config $config doctor
node apps/cli/dist/main.js --config $config init --role frontend --mode isolated --scope user --yes
node apps/cli/dist/main.js --config $config status
node apps/cli/dist/main.js --config $config role list
node apps/cli/dist/main.js --config $config add mock-mcp --yes
node apps/cli/dist/main.js --config $config runtime doctor
```

所有命令支持 `--json`、`--quiet`、`--no-color` 和 `--non-interactive`。开放 Hub 不配置 `hub.authRef` 即可匿名访问；启用鉴权后再配置 Secret 引用，例如 `authRef: NOVA_HUB_TOKEN` 并设置 `$env:NOVA_HUB_TOKEN='...'`。源站凭据同样只保存引用，值不会写入 YAML、状态或日志。

## 迁移到另一套内网

复制 [internal.example.yaml](manifests/deployments/internal.example.yaml)，只修改：

1. `metadata.id` 与 Hub URL；开放 Hub 删除 `hub.authRef`，鉴权 Hub 保留并替换它。
2. GitLab `baseUrl/rootGroup/skillGroupPath/pluginGroupPath/authRef`。
3. npm `registry/adapter/scopes/packagePatterns/authRef`。
4. 企业 CA、代理、`allowedHosts` 和重定向白名单。
5. Runtime 模式与风险信任策略。
6. 把角色 Seed 中 `mappingStatus: pending` 的能力映射成目标 Catalog 的真实 ID，再执行 `pnpm prisma:seed`。

构建镜像不复制本机 `.npmrc`。私有源使用 BuildKit 的 `--secret id=npmrc,src=<内网配置文件路径>`。启用个人工作台时叠加 `docker-compose.workbench.yml` 并准备 `runtime/hub.env`、`runtime/directory.json` 及上级目录的服务端构建产物。该覆盖配置开启 Hub 鉴权并使用单实例持久卷，具体配置见[受管工作台](apps/hub-api/WORK-DESIGNS.md)。

Nexus npm 可用 `adapter: nexus` 和 `https://nexus.example.invalid/repository/nova-hosted/`。显式种子和静态索引优先。省略两者时至少设置 scopes 或 packagePatterns，并授予该仓库的组件列表和 npm 元数据读取权限。同步按同源 [Nexus Components API](https://help.sonatype.com/en/api-reference.html) 分页匹配包名，然后按 npm 元数据加载精确版本。非标准代理路径可用种子或同源静态索引，生产环境建议限定私有 hosted 仓库。

代码不依赖固定 Group、Scope、Registry、域名或品牌路径。生产环境建议显式使用 `static-index`、`nexus`、`cnpm` 或 `npm-compatible`，不要依赖自动猜测私有源能力。

## 质量检查

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:smoke:public
pnpm release:check
```

公网冒烟是非确定性检查，不应放进强制 CI；内网上线前仍需用真实 Token、企业 CA/代理、嵌套 Group 和至少一个真实 Skill/Plugin/MCP 做验收。

详细文档：

- [Hub 内网离线交付](docs/hub-offline-delivery.md)：pnpm 10 store、本地开发、原始 npm 包入源与外部 PostgreSQL 镜像部署。
- [架构](docs/architecture.md) 与 [架构决策](docs/architecture-decisions.md)
- [Hub 部署](docs/hub-deployment.md) 与 [运维](docs/operations.md)
- [CLI 使用](docs/cli-usage.md) 与 [故障排查](docs/troubleshooting.md)
- [Capability Manifest](docs/capability-manifest.md)、[Role 编写](docs/role-authoring.md)、[安全](docs/security.md)
- [1.0 验收报告](docs/acceptance-report.md) 与 [完成矩阵](docs/completion-matrix.md)
- [完整仓库目录树](docs/repository-tree.md)
