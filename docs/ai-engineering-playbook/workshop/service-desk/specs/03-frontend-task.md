# 可直接发给 Agent 的前端任务 · TICKET-101-FE

你是前端助手。我负责业务确认和合并。

先读 00-baseline、01-feature-spec、02-api-contract 和 web/tickets。先只读输出调用链与最小计划，确认后实现。允许改 `web/` 的业务组件、composable、HTTP 适配器和前端测试；不得改 `api/`、共享字段、依赖版本、锁文件和 CI。

实现 FE-01～FE-06：筛选／分页／乱序保护，错误和空状态；草稿与幂等键；提交中禁用；409 刷新但不自动覆盖；账号切换清空旧结果。根组件保持薄，按 props 下发／事件上报，不让子组件直接修改列表。

先运行 search-race 旧实现看业务断言失败，再在现实现里修。使用可控 Promise，不能通过增加超时、删除断言或跳过测试变绿。

命令：`pnpm run typecheck`、`pnpm test`、`pnpm run build`、`pnpm run verify:evolution`。没有跑真实浏览器就把键盘交互、双窗口冲突和页面视觉列为待验，不写成全部完成。

遇到 API 约定不清或需要新依赖先停。结束输出：改动、AC→证据、命令与退出码、未验证项、风险与回退。不得提交、推送或调用真实生产工具。
