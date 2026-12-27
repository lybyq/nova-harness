# Harness Hub 内网交付：本地开发、依赖入源与镜像部署

本文只针对 `nova-harness` Hub 仓库，不是 `super-harness` 桌面仓库。镜像是 Linux/amd64 服务端镜像，不是 Windows 桌面安装包。三种材料用途不同：store 用于本地离线安装，原始 npm tarball 用于依赖镜像入源，Docker 镜像用于直接部署。

本次实际执行结果见 [2026-10-12 验证记录](hub-offline-validation-20261012.md)，不把下面的操作示例当成真实内网验收结果。

## 一、交付材料

| 文件                                   | 用途                       | 解压后的主要内容                                                               |
| -------------------------------------- | -------------------------- | ------------------------------------------------------------------------------ |
| `harness-hub-source.7z`                | 继续修改 Hub 源码          | `workspace/`，不包含账号、Git 数据及 node_modules                              |
| `harness-hub-dev-materials.7z`         | Windows x64 离线开发与构建 | `toolchain/`、`pnpm-store/v10/files`、`pnpm-store/v10/index`、`assets/prisma/` |
| `harness-hub-npm-materials.7z`         | 将第三方依赖导入内网 npm   | `registry-materials/inventory.json` 与原始 `.tgz`                              |
| `nova-harness-docker-images-1.0.0.tgz` | 不修改代码，直接部署 Hub   | `nova-harness:1.0.0`，包含前后端、固定 pnpm 和 Prisma 运行依赖                 |
| `sha256.json`                          | 检查传输完整性             | 每个交付文件的长度与 SHA256                                                    |

每个发送文件必须小于 2 GB。超过时使用 7-Zip 分卷，每卷最多 1,800,000,000 字节，文件名为 `.7z.001`、`.7z.002` 等。Bandizip 打开 `.001` 解压，所有卷必须放在同一目录，不要单独解压 `.002`。镜像若有分卷，先解出里面的 `.tgz` 再 `docker load`。

自动归档脚本统一使用分卷格式，即使只有一卷也会命名为 `.7z.001`，属于正常结果。

开发材料和源码解压到同一个目录，例如 `E:/hub-transfer`，得到 `workspace`、`toolchain`、`pnpm-store`、`assets` 等同级目录。pnpm 程序固定为 10.34.6，store 使用 v10。Node 与 npm 已随 Windows 材料携带，不依赖目标电脑的全局 pnpm 或 Corepack。

## 二、内网本地开发

需要 Windows x64、可用的内网 PostgreSQL，以及 PowerShell。先将源码解压到一个全新目录；不要将外网 node_modules 直接覆盖到内网旧仓库。若内网仓库已有改动，先备份并比较源码差异，离线脚本不负责合并业务修改。

在 PowerShell 执行：

```powershell
& E:/hub-transfer/workspace/scripts/install-offline.ps1 `
  -MaterialsDirectory E:/hub-transfer `
  -WorkspaceDirectory E:/hub-transfer/workspace
```

脚本使用固定工具链和指定 store，执行 `install --offline --frozen-lockfile --ignore-scripts`，然后使用随包 Windows Prisma 引擎生成 Client 并构建。禁止去掉 `--offline` 掩盖缺包。因为 Prisma 的原生引擎不是普通 npm tarball 内容，单独携带并设置 `PRISMA_QUERY_ENGINE_LIBRARY`、`PRISMA_SCHEMA_ENGINE_BINARY`；其他原生依赖使用 store 中的平台包。

安装完成不代表数据库已经初始化。准备独立的开发库，再执行：

```powershell
$env:DATABASE_URL = 'postgresql://用户名:密码@内网数据库地址:5432/harness_dev'
$env:NOVA_HUB_AUTH_ENABLED = 'false'
$env:NOVA_DEPLOYMENT_CONFIG = 'E:/hub-transfer/workspace/manifests/deployments/internal.offline.yaml'
$env:PRISMA_QUERY_ENGINE_LIBRARY = 'E:/hub-transfer/assets/prisma/query_engine-windows.dll.node'
$env:PRISMA_SCHEMA_ENGINE_BINARY = 'E:/hub-transfer/assets/prisma/schema-engine-windows.exe'
& E:/hub-transfer/toolchain/pnpm.cmd -C E:/hub-transfer/workspace prisma:migrate
& E:/hub-transfer/toolchain/pnpm.cmd -C E:/hub-transfer/workspace prisma:seed
& E:/hub-transfer/toolchain/pnpm.cmd -C E:/hub-transfer/workspace dev
```

API 为 `http://127.0.0.1:3200/api/v1`，网页为 `http://127.0.0.1:3210`。修改部署 YAML 中的 Hub、GitLab、npm、Group、包列表、白名单等；来源账号通过环境提供，不写进源码。业务 MCP 的源码和依赖不属于此 Hub 项目的第三方依赖清单，仍由对应资源仓库提供。

后续需要新增依赖时，将项目 `.npmrc` 的 registry 改为 `http://npm-registry.esg.classified.cn/`，使用已完成依赖镜像的私有源。若仅有这个 store，没有镜像源且没有新包，不能离线新增未携带的依赖。Windows store 不等于 Linux 构建环境；服务器直接使用已构建镜像。

## 三、把依赖发布到内网 npm

`registry-materials` 保存原始 npm tarball，包含冻结锁中的开发、运行与跨平台可选包。不要从 node_modules 重新 `npm pack`：会改变原始字节，导致与冻结锁的完整性摘要不匹配。workspace 包属于自己的源码，不在第三方下载清单中。

先在内网配置发布账号。发布地址已确定为 `http://npm-registry.esg.classified.cn/`，但必须由内网管理员确认这个入口允许写入；只读代理源不能接收 publish。认证放进用户配置或临时环境，不写进仓库或交付包。HTTP 传输不会加密账号和包内容；使用范围受控的内网账号。

用新的 PowerShell 窗口执行，先完整验证，再显式上传：

```powershell
$env:HARNESS_NPM_CLI = 'E:/hub-transfer/toolchain/node/node_modules/npm/bin/npm-cli.js'
& E:/hub-transfer/toolchain/pnpm.cmd -C E:/hub-transfer/workspace offline:registry verify `
  --directory E:/hub-transfer/registry-materials
& E:/hub-transfer/toolchain/pnpm.cmd -C E:/hub-transfer/workspace offline:registry publish `
  --directory E:/hub-transfer/registry-materials `
  --registry http://npm-registry.esg.classified.cn/ --allow-http
```

脚本不执行包生命周期脚本。已存在且 integrity 一致的版本跳过；同版本不同内容立即停止，不尝试覆盖。上传后重新读取远端 integrity，匹配冻结锁才继续。支持失败后再运行，外网准备过程不会替你上传。

pnpm 10.34.6 程序已随 toolchain 交付；如果私有源也需要 pnpm 包，单独导入 `registry-tools/pnpm-10.34.6.tgz`，其完整性记录见该目录清单。Node exe、Prisma 引擎和 Docker 基础层不属于 npm 包，不能用 npm publish 上传。

## 四、直接部署 Docker 镜像，连接外部 PostgreSQL

目标服务器需要 Linux/amd64 Docker Engine 与 Compose 插件；不需要 Node、pnpm，也不需要联网安装依赖。外部 PostgreSQL 由你提供，不包含在本次默认镜像归档中。导入后不要运行 `up --build` 或 `docker pull`。

```bash
docker load -i nova-harness-docker-images-1.0.0.tgz
docker image inspect nova-harness:1.0.0
```

将交付源码中的 `docker-compose.internal.external-pg.yml` 与 `manifests/deployments/internal.offline.yaml` 按原相对目录放好，修改部署 YAML。准备 Compose 同目录的 `.env`，填入真实账号，不要将它提交到 Git：

```dotenv
NOVA_DATABASE_URL=postgresql://用户名:密码@数据库服务器:5432/harness
NOVA_SECRET_CORP_GITLAB_TOKEN=
NOVA_SECRET_CORP_NPM_TOKEN=
```

数据库地址不能填容器里的 `127.0.0.1`，除非数据库确实在同一个容器中。数据库账号应限定这个库的必要权限；密码含特殊字符时按 URL 规则编码。先备份数据库，再由运维执行一次迁移与初始化：

```bash
docker compose -f docker-compose.internal.external-pg.yml config --quiet
docker compose -f docker-compose.internal.external-pg.yml --profile tools run --rm --pull never hub-migrate
docker compose -f docker-compose.internal.external-pg.yml up -d --pull never
docker compose -f docker-compose.internal.external-pg.yml ps
curl http://127.0.0.1:3200/api/v1/health
```

三个服务共用 `nova-harness:1.0.0`：迁移工具、API 和前端。前端容器通过 `http://hub-api:3200` 访问 API；浏览器访问部署服务器的 `3210` 端口。免登录已通过 Compose 固定为 `NOVA_HUB_AUTH_ENABLED=false`，不需要 Hub 登录令牌，但 GitLab/npm 来源是否匿名仍取决于那些服务。

实际访问 GitLab、npm、MCP 的权限与资源同步必须在内网验证。本地模拟服务成功、镜像启动成功，都不能替代真实内网验收。桌面连接这个 Hub 时注入部署服务器的 `/api/v1` 地址，参见 `super-harness` 的桌面部署模板。

## 五、下一次外网重新生成

```powershell
& ./scripts/prepare-intranet-materials.ps1 `
  -OutputDirectory D:/nova-hub-delivery/new-run `
  -PnpmPackagePath D:/工具链/pnpm
& ./scripts/export-offline-docker-images.ps1 `
  -OutputDirectory D:/nova-hub-delivery/new-images
```

准备脚本复制当前已跟踪与非忽略源码，包括未提交修改，不做提交、推送或上传。已有输出副本拒绝覆盖。镜像导出默认只带 Hub；使用 `-IncludePostgres` 才额外带数据库镜像。所有最终归档都必须检查哈希、分卷完整性和恢复结果；日志与实际验证结果另行记录，不把文档中的命令当成已执行证据。
