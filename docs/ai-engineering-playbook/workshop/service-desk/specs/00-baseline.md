# 接手记录 · TICKET-101

- 项目：企业工单协作中心；教学基线，不对应某公司的生产代码。
- 业务：alpha、beta 项目各自管理工单，操作者和只读者权限不同。
- 原问题 A：旧查询忽略租户，位于 `legacy/query.before.ts`。
- 原问题 B：旧前端请求结果无序号保护，位于 `legacy/useTickets.before.ts`。
- 现实现：api 与 web 目录；完整验收跑当前实现。

检查命令：`pnpm run typecheck`、`pnpm test`、`pnpm run verify:evolution`、`pnpm run build`。运行前确认 Node、独立依赖与 4317／4318 端口；此记录不保存用户真实 token。

不允许：扫描修改真实 nova-harness、改依赖源或其他项目锁文件、全局重构、用生产数据库测试。

首轮产物：调用链、风险、AC→测试表、Owner 决策。教学中不填虚构 commit；在你自己的练习仓库真实提交后补 `git rev-parse HEAD` 输出。
