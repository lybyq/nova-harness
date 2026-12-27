# 10 · 前端项目实战：从“能显示”演进到“可维护、可验证”

## 10.1 本次你扮演前端 Owner

接手场景是企业工单列表：常见旧页面能显示数据，却把请求、表单、权限和状态混在一起。此实训保留的旧代码明确只有查询缺陷对照，不伪装成一套历史生产项目。我们不先把所有目录重写，只处理本次范围：筛选、分页、请求乱序、创建失败保留、版本冲突、账号切换。

验收不是“页面好看”：快速改关键词不能显示旧结果；筛选从第一页开始；创建失败保留输入；提交中不重复发送；只读账号不能操作；409 不偷偷拿新版本重试；切账号不显示旧租户内容。

## 10.2 第一步：把“帮我优化列表”变成可执行任务

把下面发给 Agent，**先不允许改代码**：

```text
请接手 enterprise-ticket-workshop 的前端。
先读 specs/01-feature-spec.md、02-api-contract.md，以及 web/tickets 下源码和测试。
这一步只读，不改文件，不安装依赖，不修改 Nest API 或 shared 字段。
请输出：
1. 从筛选输入到页面更新的调用链；
2. 哪个位置可能导致旧响应覆盖新响应；
3. 表单失败后哪些状态需要保留；
4. 组件职责、允许改动文件、每条 AC 的测试方式；
5. 仍需 Owner 决定的问题。
给出项目真实存在的检查命令，不编造 npm script。
```

你期望看到的不是“我将全面提升健壮性”，而是：`TicketFilters → query → useTickets.load → api.list → page → TicketList`；风险点在 `await api.list` 之后无条件赋值；建议写可控 Promise 的乱序测试。

如果 Agent 找不到现有测试，就先让它说明缺失，不要让它马上装三个新框架。这个例子的工具链和目录已经定好。

## 10.3 第二步：拆组件，先定数据走向

| 文件 | 唯一职责 | 输入／输出 |
|---|---|---|
| App.vue | 根组合入口 | 只挂工作台 |
| TicketWorkbench.vue | 组装功能、账号、审计视图 | 将 composable 状态交给子组件 |
| TicketFilters.vue | 编辑 q／status | 两个 v-model，refresh 事件 |
| TicketList.vue | 展示加载／失败／空／数据四种状态 | tickets 等 props；move／inspect／retry 事件 |
| TicketCreateForm.vue | 草稿与本地校验 | busy／readonly／savedCount；submit 事件 |
| PaginationFooter.vue | 翻页控件 | page／pages／total；change 事件 |
| useTickets.ts | 列表和写入的异步状态 | API 依赖、当前身份；只读结果与动作 |
| api.ts | HTTP 细节与错误 | token getter；返回类型化 Promise |

为什么不全部放 Pinia？这些状态只属于当前工作台，没有跨路由共享的明确需求。先用 composable 控制状态，真的出现多个页面需要一致数据再上全局 store。不要为了“企业级”把每个 input 都塞到全局。

## 10.4 第三步：先让旧搜索实现变红

真实问题：用户先搜 A，再搜 B；B 先返回，A 后返回。旧实现最后显示 A，看起来像用户搜索失效。

```text
请求 A 发出 ──────────────────── 返回旧结果 A
          请求 B 发出 ── 返回新结果 B
正确结果：最后仍是 B；不按“最后返回的请求”决定显示。
```

直接运行：

```powershell
pnpm run verify:evolution
```

这个命令把 **同一个** `search-race.test.ts` 分别指向 `legacy/useTickets.before.ts` 和现实现。旧实现会把 total 从 2 覆盖为 99，所以因断言失败；现实现保持 2。测试用手动 resolve 的 Promise 控制顺序，不靠睡几秒猜网络。

测试最关键的部分就是：

```typescript
// pending[0] 是旧请求，pending[1] 是新请求。
pending[1]({ items: [], total: 2, page: 1, pageSize: 5 });
// 等待状态更新后才让旧请求返回。
pending[0]({ items: [], total: 99, page: 1, pageSize: 5 });
expect(state.page.value.total).toBe(2);
```

正式测试文件包含必要的 nextTick 和作用域释放。不要把这段节选脱离上下文直接当完整测试。

## 10.5 第四步：最小修复是什么，为什么两道保护

`useTickets.ts` 的核心是：每次加载递增序号，取消前一个请求，只有当前序号可以写结果和结束 loading。

```typescript
controller?.abort();
const current = ++sequence;
const request = new AbortController();
controller = request;
const result = await api.list({ ...query }, request.signal);
if (current === sequence && !request.signal.aborted) page.value = result;
```

abort 节约资源，请求序号保证结果正确。不能只靠 abort：适配器、缓存层或测试替身未必严格停止返回。`finally` 同样要核对序号，否则旧请求结束会把新请求的 loading 提前关掉。

筛选变化时把 page 设回 1。页面“没有结果”不一定是后端错，可能用户原来在第 8 页、筛选后只剩 2 条。如果字段变化与加载分别触发，要确认没有重复请求或旧页覆盖。

## 10.6 第五步：创建表单不是成功弹个 Toast 就结束

这个项目用三个动作解决真实问题：

1. 本地草稿由表单维护，API 失败不清空。
2. 同一份草稿保持同一 requestKey，重试不会创建重复单；修改内容后换新键。
3. 只有后端成功、`savedCount` 变化时清空草稿；提交期间禁用输入和按钮。

```typescript
let requestKey = crypto.randomUUID();
watch(() => JSON.stringify(draft), () => {
  requestKey = crypto.randomUUID();
}, { flush: 'sync' });

// 原内容重试时不会执行上面的字段变化，所以仍沿用原键。
emit('submit', {
  title: draft.title.trim(),
  description: draft.description.trim(),
  priority: draft.priority,
  requestKey,
});
```

这是行为节选；提交前还有长度校验，完整源码在表单组件。后端也会独立校验，前端校验不是安全措施。真实系统若要跨刷新保留草稿，应另加按身份／项目隔离的存储和清理规则，不能把所有人的草稿共用一个 localStorage key。

组件测试通过 DOM 输入、提交事件、可见提示和禁用状态验证，不调用组件的私有 submit 函数。断言不仅检查 HTML 快照，还检查请求键是否一致、无效输入是否真的没有提交。

## 10.7 第六步：409 和切账号怎么处理

用户看见 v1，另一人已经修改到 v2；这时提交 v1 应收到 409。前端显示冲突建议并刷新，不自动抓新版本再提交同一个操作，否则“保护并发”就被客户端自动绕过了。

切账号时立即清空旧列表与审计、废弃迟到请求。表单以 session 为 key 重新挂载，避免 Alice 的草稿出现在 Ivy 的页面。服务端仍必须独立做租户校验；前端清空只是体验和防误展示。

## 10.8 第七步：这张前端 MR 如何交付

Agent 实现后你发：

```text
只检查本次前端任务，不扩大范围。
按 FE-01～FE-06 给出：改动文件、对应断言、实际命令与退出码。
重点检查：迟到响应、筛选重置页码、失败草稿、幂等键、409 自动重试、切账号。
不要删测试、改 API 字段、更新依赖或把未跑的浏览器验收写成已通过。
提供一份可放进 MR 的摘要和仍需要人工验收的场景。
```

你运行 `pnpm run typecheck`、`pnpm test`、`pnpm run build`，然后在真实浏览器手动做：快速筛选、只读账号、断开 API 后提交、两窗口版本冲突、切租户。DOM 单测不是完整浏览器 E2E；本材料不把它们混称。

可直接套用的已填写材料在 [前端任务单](workshop/service-desk/specs/03-frontend-task.md) 和 [MR 示例](workshop/service-desk/specs/05-merge-request.md)。

## 10.9 怎么套到你的老前端

保留旧 UI 库、路由和约定；只把待改页面的接口逻辑收敛到适配器与局部 composable。先加复现测试，再移出逻辑，再改业务行为。表格库不同不影响“请求序号、页码重置、失败草稿、明确错误”的原则；不要直接把教学 CSS 覆盖你们真实产品样式。
