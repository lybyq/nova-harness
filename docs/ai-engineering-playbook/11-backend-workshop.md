# 11 · 后端项目实战：Nest 用例、SQL、锁与事务真正串起来

## 11.1 本次你扮演后端 Owner

需求不是“新增 CRUD”：列表不能串租户；相同创建请求不能重复；只允许 OPEN→IN_PROGRESS→DONE；过期版本不得覆盖；业务更新与审计要一起提交。

一条请求各层的职责：

```text
Controller：读 HTTP、解析已验证身份、调用用例
Service：校验输入、检查权限、决定能否流转、组织事务
Store：执行 SQL、提供同一连接的事务
数据库：约束、原子提交、条件更新
```

Nest 的依赖注入负责把 TicketService 实例交给 Controller，不会自动添加事务、租户条件或行锁。你不写这些规则，框架不会替你补出来。

## 11.2 第一步：只读分析的任务怎么给

```text
先读规格、API 约定、api/app.ts、ticket.service.ts、ticket.store.ts 与现有测试。
本轮只分析，不修改：
1. 身份在哪确认，tenantId 从哪里来？
2. 哪些 SQL 需要按租户限定？
3. 同一 requestKey 重试与换内容如何区分？
4. 状态更新和审计如何保证同成同败？
5. version 冲突返回什么，前端怎么处理？
列出最小改动与测试，不引入 Redis、消息队列或新 ORM。
```

你要核对 Agent 有没有指出：不能信任请求体 tenantId；列表、更新、审计查询都要按身份限定；只校验 POST、漏掉 GET 审计也会泄露。

## 11.3 第二步：先让租户泄露测试变红

`legacy/query.before.ts` 故意使用 `SELECT * FROM tickets`，忽略 actor。测试在 alpha、beta 各造一张同名工单，再让 alpha 查询，断言只能得到一张。

`pnpm run verify:evolution` 会让同一测试分别跑旧查询与现查询：旧的 total=2，新的 total=1。它验证的是数据隔离，不是“加了一个 tenantId 字段就算完成多租户”。

正确列表的过滤条件来自服务器：`tenantId = actor.tenantId`。q／status 再追加参数绑定条件，最后按稳定字段排序和分页。总数查询与数据查询使用同一过滤；不能分页后才在内存里剔除其他租户。

## 11.4 第三步：HTTP 输入校验和业务校验分开

Zod 检查：标题／描述长度、枚举、UUID 幂等键、正整数版本、页码与最大 pageSize；strict 拒绝客户端注入 tenantId 等未知字段。之后用例检查用户是否可写、资源是否可见、状态能否流转。

| 情况 | 本项目 HTTP 结果 | 谁负责 |
|---|---|---|
| 未登录／无效演示身份 | 401 | 身份解析；生产换可信 Guard |
| 字段不合法／分页过大 | 400 | 输入 schema |
| 只读用户直接调用写接口 | 403 | Service 权限检查 |
| 不存在或不可见工单 | 404 | 租户资源查询 |
| 过期版本／非法状态流转／幂等键冲突 | 409 | 用例与条件更新 |

本机 demo 的 bearer 值只是固定夹具，不能直接给同事部署当企业登录。上生产必须替换 SSO／OIDC／服务会话，关闭演示账号，并明确授权、审计和部署入口。

## 11.5 第四步：幂等不是查一下有没有就完了

创建在同一事务里做：查 `(tenantId,actorId,requestKey)` → 对比内容指纹 → 若存在返回同一工单当前快照 → 若不存在写工单、幂等记录、审计。

指纹由规范化后的 title、description、priority 计算。相同键不同内容返回 409，防止把新的业务意图误当重试；数据库主键约束也保护同一作用域唯一性。这个例子不承诺永久保存请求历史，真实产品需定义幂等记录保留与清理策略。

为什么带租户和用户？不同人的同一个键不能互相复用返回资源。为什么要数据库约束？服务部署多个实例时，JavaScript 内存 Map 不是全局互斥。

## 11.6 第五步：版本号如何防覆盖

用户提交 `version=1`，数据库必须实际匹配才修改：

```sql
UPDATE tickets
SET status = ?, version = version + 1, updatedAt = ?
WHERE id = ? AND tenantId = ? AND version = ? AND status = ?;
```

真正关键的是检查 affected rows：等于 1 才成功，否则返回冲突。只先查版本、随后无条件 UPDATE，两个请求都可能读到同一个旧版本后互相覆盖。

```typescript
const result = store.db.prepare(sql).run(/* 经校验的参数 */);
if (result.changes !== 1) {
  throw new ConflictException('工单已被其他人修改，请刷新后重试');
}
```

完整代码还会在更新前检查合法状态机。状态机和 version 解决不同问题：前者约束业务流程，后者防覆盖旧快照。不能只保其中一个。

## 11.7 第六步：事务到底保护了什么

本项目事务的结构很短：

```typescript
db.exec('BEGIN IMMEDIATE');
try {
  const result = operation(); // 同步 SQL，只用当前连接
  db.exec('COMMIT');
  return result;
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
```

在 `move()` 的 operation 中更新状态并写审计。如果审计写失败，就回滚状态；不会出现“状态改成功却没有记录”。测试通过故意让 appendAudit 抛错来验证真实回滚，数据库操作本身不是 Mock。

**SQLite 的 BEGIN IMMEDIATE 是写事务串行机制，不是 PostgreSQL 的单行锁。** 本例适合本机练习，不据此推断高并发吞吐。换 PostgreSQL 可以保留版本条件 UPDATE＋同一事务；若选择悲观策略则在同一事务连接中 SELECT…FOR UPDATE，再校验状态。Nest 没有跨 ORM 的万能事务注解。

Prisma：所有语句用同一 transaction client。TypeORM：用同一事务 manager。Spring Boot：把用例放到实际经代理调用的事务 Service，并使用参与同一事务的数据访问；不能误以为任意方法加一个注解就一定生效。

事务内不要 await HTTP 退款、发通知之类的慢外部动作。需要可靠外部通知时使用 outbox＋重试＋消费者去重；本项目只有本地审计，没有实现消息投递，不能把 audits 表称为 outbox。

## 11.8 第七步：运行真实接口，不只看单测

启动 API 后，PowerShell 可以直接复制：

```powershell
$ticketHeaders = @{ Authorization = 'Bearer demo-alice' }
$ticketBody = @{ title = '验证并发冲突'; description = '同一版本只允许一次合法更新'; priority = 'HIGH'; requestKey = [guid]::NewGuid().ToString() } | ConvertTo-Json
$ticketResult = Invoke-RestMethod -Uri 'http://127.0.0.1:4318/api/tickets' -Method Post -Headers $ticketHeaders -ContentType 'application/json' -Body $ticketBody
$moveBody = @{ status = 'IN_PROGRESS'; version = $ticketResult.version } | ConvertTo-Json
Invoke-RestMethod -Uri "http://127.0.0.1:4318/api/tickets/$($ticketResult.id)/status" -Method Patch -Headers $ticketHeaders -ContentType 'application/json' -Body $moveBody
# 原 version 再请求应该冲突，不应覆盖。
Invoke-RestMethod -Uri "http://127.0.0.1:4318/api/tickets/$($ticketResult.id)/audits" -Headers $ticketHeaders
```

HTTP 测试会真实启动 Nest 的随机本机端口，同时发两个相同版本的更新，断言一个 200、一个 409，且只多一条审计。它验证当前单进程 + SQLite 组合，不证明多个服务进程或 PostgreSQL 的生产性能。

## 11.9 第八步：后端 MR 要说明什么

除了“新增三个接口”，必须说明租户条件、身份来源、幂等范围、合法状态图、409、事务内 SQL、迁移和回滚。Review 时特意看漏掉的 SELECT 和审计接口，而不是只看 Controller 装饰器。

已填写 [后端任务单](workshop/service-desk/specs/04-backend-task.md)、[API 约定](workshop/service-desk/specs/02-api-contract.md)、[MR 示例](workshop/service-desk/specs/05-merge-request.md) 可以直接改成你的需求。

## 11.10 套到 Java／Python 服务怎么对应

| 本例 | Java Spring Boot | Python 服务 |
|---|---|---|
| Controller | Controller＋认证过滤器 | 路由＋认证依赖／中间件 |
| Zod 输入 | Bean Validation＋DTO | Pydantic 或现有校验层 |
| TicketService | 用例 Service | 业务 Service |
| SQLite Store 事务 | 当前 ORM／JDBC 同一事务 | SQLAlchemy／当前数据库事务 |
| version 条件 UPDATE | mapper 更新行数／乐观版本 | 条件更新结果行数 |

不要为接入 AI 把已有 Java 后端换成 Nest。换的是可执行任务和验证方式，保留现有团队栈。
