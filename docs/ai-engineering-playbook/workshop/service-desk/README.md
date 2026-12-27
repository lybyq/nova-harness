# 企业工单协作中心：前端＋后端工程实训

本项目与真实业务隔离；代码、教学账号和数据仅用于本机学习。前端 Vue 3＋TS，后端 NestJS＋TS＋SQLite，同一业务前后端分目录独立职责，共用接口类型。完整讲解从上级手册第 09～14 章开始。

## 环境与安装

- Node 22.20+、pnpm 10.34.6；SQLite 使用 Node 内置模块，会显示实验特性警告。
- `package.json` 和 `pnpm-lock.yaml` 固定依赖；不修改 nova-harness 的包和锁。
- 包内不含 node_modules。内网必须先有这些依赖的私有源或可用 store，不能只凭源码保证离线安装。

```powershell
cd workshop/service-desk
pnpm install --ignore-workspace --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run verify:evolution
pnpm run build
```

目录位置以实际解压位置为准。如果复制了项目但仍位于更大 pnpm 工作区内，安装时保留 `--ignore-workspace`。不需要 Git、数据库服务器或 C++ 工具就能做本例的应用验证；需要 Node 所带 SQLite 支持。

内网安装例子：`pnpm install --ignore-workspace --offline --frozen-lockfile --store-dir D:/你们实际可用的store`。路径只是说明，需要换成已有 store。缺包就补齐或用内网私有源安装，不改锁文件伪装成功。

当前双仓开发机可先执行 `node tools/use-local-toolchain.mjs` 复用已有依赖。它只创建本项目 node_modules 目录链接，不访问网络、不安装或覆盖已有依赖；跨机器不成立，不能把这些绝对路径链接作为内网依赖包交付。

## 启动与真实操作

两个终端，在本项目目录分别运行：

```powershell
pnpm run dev:api
# 另一个终端
pnpm run dev:web
```

前端：`http://127.0.0.1:4317`；API：`http://127.0.0.1:4318/api/tickets`。端口占用先查进程，不随意终止其他业务。本项目只监听本机；不要改 0.0.0.0 后把教学账号当生产认证。

教学账号：Alice（alpha，可写）、Bob（alpha，只读）、Ivy（beta，可写）。切换后检查列表、草稿和审计不串数据。创建一条工单、开始处理、完成、查看审计；两个浏览器窗口查看同一版本再更新，应看到冲突与刷新，而不是静默覆盖。

开发 Vite 已配置同源 `/api` 代理。`dist/web` 部署到反向代理时也要配置同源 `/api` 到 Nest 服务；仅把静态文件拷贝到任意 Web 服务器不会自动连通后端。`pnpm start` 只启动编译后的 API，不负责托管前端。

## 真正能练的演进

`legacy/query.before.ts` 会泄露其他租户；`legacy/useTickets.before.ts` 会让旧搜索覆盖新结果。`pnpm run verify:evolution` 切换被测实现，**不改断言**：旧实现业务断言失败，现实现通过。它不伪造完整历史提交，也不会覆盖你的当前源码。

完整验收包括：输入、只读写拒绝、租户隔离、幂等、状态机、过期版本、审计回滚、真实 HTTP 并发、搜索乱序、表单错误与幂等键。Vue 组件用官方 createApp＋DOM 事件做行为断言，不依赖新增 Test Utils 包。固定 Vitest 3 的分环境选项会提示弃用；升级工具链时迁移至 projects，不能压制真实失败。

## 限制

没有实现企业 SSO、正式用户系统、生产授权模型、附件、分配负责人、通知投递、部署平台、浏览器 E2E、压测、备份恢复与制品签名。审计不是 outbox；SQLite 写事务不是 PostgreSQL 行锁。并发 HTTP 测试是本机单进程，不能由此宣称多实例生产安全或吞吐达标。

停止用终端 Ctrl+C；数据在 `.data/tickets.sqlite`，不会自动删除。重置前先备份并确认只删本教学数据，不操作真实项目数据库。构建和测试产物可重建，交付源码包不包含目录链接和 node_modules。
