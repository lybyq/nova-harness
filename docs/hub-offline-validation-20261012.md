# Harness Hub 离线交付验证记录（2026-10-12）

范围是 `E:/ai/nova-harness` 的当前工作树，包括已有未提交修改；未提交、推送或上传私有源。桌面仓库与桌面安装器不属于本轮。大型材料位于 `D:/nova-hub-delivery`，Docker 内部缓存沿用机器已有存储设置，未迁移虚拟磁盘。

## 已执行并通过

- 原 E 盘仓库使用固定 pnpm 10.34.6，冻结锁离线安装、Prisma Client 生成与完整构建成功；没有换用 pnpm 11。
- D 盘独立源码副本重新安装、生成 Prisma 与构建成功；新增导出脚本直接依赖声明已补齐，最终冻结锁离线同步成功。
- 从最终交付格式解压源码、工具链、store、Prisma 资产与 npm tarball，在全新目录中以不可用 npm/代理地址完成 `install --offline --frozen-lockfile --ignore-scripts`：13 个 workspace、498 个 Windows 包，downloaded=0；Prisma 生成与完整构建成功。
- 冻结锁中的 595 个第三方 npm 版本逐项通过原始 SRI 校验，包含锁内其他平台的可选包；解压交付归档后再次全部验证。另携带并验证 pnpm 10.34.6 原始 tarball。
- 制品导出两项定向测试通过，覆盖带凭据 URL 拒绝、HTTP 显式许可、原始字节、续传、本地损坏与锁变化拒绝；新增脚本定向 ESLint、TypeScript 和 PowerShell 解析通过。
- 三类 7z 分卷归档均通过 CRC 检查，源码与开发材料实际恢复验证通过。归档不携带 node_modules、.env 或 pnpm 的机器级 projects 链接。
- Docker Desktop 在用户明确同意后重启，未删除镜像、容器或卷。首次 npm 下载连接重置失败；增加下载重试后镜像构建成功。
- `docker-compose.internal.external-pg.yml config --quiet` 成功。镜像为 Linux/amd64，固定 pnpm 10.34.6；实测 Node 22.23.3、Prisma 6.19.3 与 linux-musl-openssl-3.0.x 原生引擎。
- `docker run --network none` 下，前后端产物存在，pnpm 与 Prisma 版本和引擎可用，没有依赖 Corepack 首次下载。
- Docker 内部隔离网络中，用临时 PostgreSQL 17.6 成功应用两个 migration、执行 seed、启动免登录 API、读取 8 个角色、取得前端 HTML 并验证前端 API 代理；未发布宿主端口，临时容器与网络已清理。
- 镜像 `.tgz` CRC、实际 `docker load` 与镜像 ID 一致性验证通过。默认归档只含 Hub 镜像，不携带外部 PostgreSQL。

## 镜像身份

- Tag：`nova-harness:1.0.0`。
- ID：`sha256:471432641f7102e2012685d832610371d28f57c7a11e37d375efdc8ab0989e58`。
- 未压缩镜像大小：697,339,044 字节。
- Docker TGZ：221,444,192 字节。
- TGZ SHA256：`A5D85806B3CBA14FFFB6244337C7881DE7879B04BABA6D3E88AB3324054F40CF`。

## 尚需内网验收

真实 PostgreSQL 连接及权限、现有数据库升级兼容性、GitLab/npm 源权限、来源同步和 MCP 资源下载必须在内网执行。595 个包已准备不等于已上传私有源。临时库迁移成功不代表可以不备份就迁移业务库。Skill、MCP 和 Plugin 各自的业务依赖不自动属于 Hub 仓库依赖闭包。

本次未运行全量测试或全量 lint，不将定向检查写成全仓通过。操作步骤见 [Hub 离线交付手册](hub-offline-delivery.md)；原始构建、恢复与镜像冒烟日志位于 `D:/nova-hub-delivery/logs` 及 `run-20261012/logs`。
