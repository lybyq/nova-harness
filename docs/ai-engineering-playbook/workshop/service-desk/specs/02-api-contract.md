# TICKET-101 · 前后端接口约定

基础地址 `/api/tickets`，JSON，同源代理。教学 Authorization 为 `Bearer demo-alice`、`demo-bob` 或 `demo-ivy`，仅本地夹具。生产必须替换身份解析。

| 方法／路径 | 输入 | 成功 | 失败 |
|---|---|---|---|
| GET /api/tickets | q、status=ALL/OPEN/IN_PROGRESS/DONE、page、pageSize≤20 | 200：items,total,page,pageSize | 400／401 |
| POST /api/tickets | title 3–80、description 5–2000、priority、UUID requestKey | 201：工单当前快照 | 400／401／403／409 |
| PATCH /api/tickets/:id/status | version 正整数、status=IN_PROGRESS/DONE | 200：新状态与 version | 400／401／403／404／409 |
| GET /api/tickets/:id/audits | URL 编号，身份可见 | 200：审计数组 | 401／404 |

所有响应工单字段见 `shared/contracts.ts`。状态机不允许跳级或退回。不可见资源统一 404，避免证明其存在。错误 message 是可展示短文，客户端按 status 处理关键分支，不解析中文内容决定逻辑。

前端先使用 TicketApi 替身开发与测试，联调再切 HTTP 实现。不能把 query 中带 tenantId 当多租户实现。接口变化要同时改类型、后端 schema、前端适配器与测试，并让双方 Owner 确认。
