# 无依赖 SDD＋TDD 教学例子

需要 Node.js 22 或以上；不需要 npm install，不连网络、数据库，不修改用户项目。

```powershell
node --test order.test.mjs
node verify-red-green.mjs
```

- `order.before.mjs`：故意保留业务缺陷的旧实现。
- `order.mjs`：修正后的纯领域决策。
- `order.test.mjs`：同一套验收测试，不因被测版本改变断言。
- `verify-red-green.mjs`：子进程分别跑旧／新实现，确认旧实现因业务断言失败、新实现通过。

手动查看 Red 的详细失败：

```powershell
$env:ORDER_IMPLEMENTATION = 'before'
node --test order.test.mjs
Remove-Item Env:\ORDER_IMPLEMENTATION
```

此时测试退出非零是预期教学结果。不要用缺少依赖或语法错误充当 Red。测试只证明纯函数行为：真实 HTTP 身份、ORM 事务、行锁、唯一约束、outbox、并发、消息去重仍需接真实系统集成验证。
