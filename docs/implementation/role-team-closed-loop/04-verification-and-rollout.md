# 验证、内网试用与发布回退

> 所有表格是**待执行验收项**。文档检查通过不代表下面的程序测试通过，更不代表真实 MCP 权限已经验证。

## 1. 证据分层

| 层级 | 用途 | 不能替代什么 |
| --- | --- | --- |
| 文档／Schema 检查 | 样例一致、字段明确、引用合法 | 程序实际支持这些协议 |
| 单元测试 | 解析、状态、CAS、产物／权限判定 | 官方服务真实生命周期 |
| 真实服务组合测试 | Cordis、官方 Tools／Team／Storage 的接入行为 | 内网账号和业务系统权限 |
| 内网联调 | 真正 GitLab／npm／MCP／模型／项目 | 全部生产环境、所有用户和故障组合 |
| 真实工作验收 | 业务成果、耗时、返工与交付 | 永远无需人工监督或保证固定提效倍数 |

最终报告每项写通过／失败／未执行及证据位置，不能把自跳过当通过。

## 2. 核心零改动门禁

由 T00 记录实施起点。`git diff HEAD` 只看当前未提交内容，若中途有提交会漏掉；必须对比 **T00 的基线提交到当前工作副本**，另行核对新增未跟踪文件。

下面是审查命令样例，不会自动回退：

```powershell
Set-Location <内网super-harness目录>
git status --short
git diff --name-only <T00基线提交> -- packages vendor native
git ls-files --others --exclude-standard -- packages vendor native
git diff --check <T00基线提交>
```

如果 T00 时这些目录已有内网改动，必须与保存的基线文件清单／diff 精确比对，不能直接要求“输出一定为空”而误报别人原有修改。新增企业开发不得扩大官方核心变更。

检查官方包导入：不允许新代码导入 `@deepseek-ai/.../internal`、跨包 `packages/**/src` 或直接访问官方私有对象。依赖现有公开包的版本和导出路径纳入兼容矩阵。

## 3. 功能验收矩阵

建议把 ID 写进测试名或测试说明中，便于交接定位。

| ID | 场景 | 预期 | 层级 |
| --- | --- | --- | --- |
| D01 | 新定义未知字段／协议 | 明确拒绝，不丢字段后继续 | 单元 |
| D02 | 缺必填输入、错误类型、超大文本 | 指向具体字段，不启动模型 | 单元＋UI |
| D03 | 任务环／不存在依赖 | 发布失败 | 单元 |
| D04 | 产物来自非直接依赖节点 | 发布失败 | 单元 |
| D05 | work role 与 assignee role 不一致 | 发布失败 | 单元 |
| D06 | 两个同岗位不同 instance | 合法、独立映射 | 单元＋组合 |
| D07 | 引用入口 Skill 不在角色允许集合 | 解析失败 | 单元 |
| D08 | 同版本同内容重复发布 | 同一结果，无重复记录 | 数据库 |
| D09 | 同版本不同内容并发发布 | 一方成功、一方冲突 | 数据库 |
| D10 | 默认指针 expectedRevision 过期 | 409，事务整体无部分写入 | 数据库 |
| D11 | 默认版本／父角色／能力上新 | 已锁定 Run 不变 | 组合 |
| D12 | 历史版本被软删除 | 新发现隐藏，历史可按策略复核，不改 latest | 组合 |
| D13 | 无权限的 sourceId／越组项目 | 不带来源凭据访问目标 | 来源集成 |
| D14 | 任意 URL／归档逃逸／超大响应 | 拒绝且无残留可执行内容 | 来源集成 |
| P01 | preview | 模型、Shell、spawn、副作用计数均为零 | 组合 |
| P02 | 缺个人 MCP 配置 | 显示准确字段和配置入口，Secret 无回填 | 内网＋UI |
| P03 | 能力 installed 但 activation failed | 不让作业开始，提示修复 | 组合 |
| P04 | 旧 Hub 不支持 work-features | 新作业不可用，旧角色正常 | 契约＋UI |
| P05 | 旧 engine 不支持新 Schema | 明确不兼容，不回退宽松解析 | 制品 |
| P06 | 双击开始／网络重发 | 同 requestId 只有一个 Run | 组合 |
| P07 | 同 requestId 换输入 | 冲突，不重用旧结果 | 单元 |
| P08 | 切换项目或冒用 sessionId | Host 重新验证，不能跨项目取状态 | 组合 |
| S01 | 两次更新同 expectedRevision | 一次成功，一次冲突 | 真实存储 |
| S02 | 写入失败 | 内存和磁盘都不显示成功 | 真实存储 |
| S03 | Run 损坏／不支持的 schemaVersion | 明确失败，不清空重建 | 真实存储 |
| S04 | 同空间两个 Host 写入 | 被已有单实例／互斥机制阻止，否则不上线 | 实机 |
| S05 | 两个用户空间／Hub 地址 | Run、凭据、私有模板无交叉 | 实机 |
| S06 | 关闭新工作开关／缺存储插件 | 旧 Hub／角色仍可用 | 组合 |
| A01 | spawn 首个步骤很快执行 | 在调用工具前已有正确绑定和范围 | 真实组合 |
| A02 | 同 Lead 同时普通子 Agent | 不被误识别为模板成员 | 真实组合 |
| A03 | 错成员 claim／submit | 拒绝，不改变 owner／状态 | 组合 |
| A04 | 模型 complete／delete／改依赖 | 受管任务拒绝；旧普通团队不受影响 | 组合 |
| A05 | PTC 嵌套和动态工具注册 | 调用前仍经过 Guard | 真实组合 |
| A06 | 一个成员创建失败 | 显示部分失败，保留其余映射 | 真实组合 |
| A07 | 失败名字再用／成员上限 | 依官方规则处理，有限重试 | 组合 |
| A08 | fresh 子会话 | 具备正确输入与交接，不假设继承主聊天 | 记录回放 |
| A09 | 受管 Lead 被旧 role-apply 覆盖 | 活动 Run 中拒绝或走明确暂停切换 | 组合 |
| A10 | 下游 ready 但成员 inactive | 通过明确唤醒执行，不把 wait 当启动 | 真实组合 |
| V01 | 仅写“测试通过” | 无可信回执，不通过 | 单元＋组合 |
| V02 | 旧 commit 的测试报告 | fingerprint 不一致，不通过 | 组合 |
| V03 | 提交后文件被修改 | hash 变化，不沿用原通过状态 | 实机 |
| V04 | 路径越界／链接逃逸／目录冒充文件 | 拒绝 | 平台测试 |
| V05 | 校验超时／异常／环境不可用 | failed 或 unverifiable，不 accepted | 组合 |
| V06 | 模型调用人工 review／伪造 reviewer | 不提供该模型权限，Host 不采信提交者自报身份 | 组合 |
| V07 | 人工决定引用旧 submission | 409，要求看新结果 | UI＋组合 |
| V08 | 必需检查缺失或失败 | 不解除原生依赖 | 真实组合 |
| V09 | 单 worktree 都通过但集成失败 | Run 不完成，进入修复 | 内网项目 |
| V10 | 远端引用无读取权限 | 不泄露正文，显示不可验证 | 内网账号 |
| R01 | 验收已通过、complete 未发出崩溃 | 从 intent 续接，不能重复验收绕过版本 | 故障注入 |
| R02 | complete 成功、本地回执未保存崩溃 | 查询官方状态补回执，不盲重复操作 | 故障注入 |
| R03 | spawn 已接受、Host 返回丢失 | 按官方 roster／name 核对，不重复建队 | 故障注入 |
| R04 | 需求变更 | 影响后代 stale，旧报告不得继续放行 | 组合 |
| R05 | 校验期间需求变更 | 旧校验结果不能写入新 revision | 并发 |
| R06 | 取消已发出的远端写入 | 结果待核对，不说已回滚 | 内网沙盒 |
| R07 | maxAttempts／步骤／用量耗尽 | 暂停，不无限重试或切换规避 | 组合 |
| R08 | Plugin 热卸载／重载 | 活成员先收敛，不出现裸奔的 Guard 空档 | 真实组合 |
| R09 | Session 缺失／Hub 身份变化 | 明确无法恢复，不冒名创建续写 | 组合 |
| U01 | 普通员工走完整场景 | 无需编辑 JSON | 人工体验 |
| U02 | 验收状态和原生 idle | 不混淆，显示实际阻塞与下一步 | UI |
| U03 | 减少动画／键盘／窄窗口 | 核心流程可用 | UI |
| U04 | 离页／取消请求 | 监听和轮询释放，不重复刷新写入 | UI |
| U05 | 所有界面与日志 | 无 Secret、原始认证报错、内部思考链 | 安全检查 |
| O01 | 断外网，保持内网访问 | 使用现有制品，不临时下载 npm/pip/CDN | 实机 |
| O02 | Hub 暂不可用 | 只按已有授权缓存规则读；不把鉴权失败当离线 | 内网 |
| O03 | npm／GitLab 上传未授权 | 只生成待发布材料，不自动上传 | 组合＋内网 |

## 4. 故障注入具体做法

测试环境使用接口依赖注入和可控持久化失败点，不把测试后门留进生产 Config。

| 注入位置 | 重启后应看到什么 | 禁止行为 |
| --- | --- | --- |
| 写 Run 失败 | 无正式 Run、无外部执行 | 先 spawn 后补状态 |
| spawn 前意图已持久化 | 待创建，核对后可执行一次 | 没核对就对同名反复 spawn |
| 官方 roster 已记录、初始 prompt 尚未稳定 | 由官方恢复判定，企业状态暂停核对 | 自行改官方 provisioning 记录 |
| 提交产物已保存、验证未完成 | 仍待验证，可重跑无副作用检查 | 直接 accepted |
| 验收通过、complete-native intent 已存 | accept-committing，恢复后核对执行 | 先让依赖放行 |
| 官方 complete 已持久化、本地回执失败 | 补齐匹配回执后 accepted | 再做一次业务写入 |
| 人工确认页打开后提交已变化 | 展示新提交，旧确认失效 | 用旧页面覆盖新结果 |
| GitLab/Jira 写入生效但超时 | outcome-unknown，可查询定位 | 自动重复创建／改状态 |

所有外部写入演练只在测试项目／沙盒账户进行。测试不包含生产部署，也不要求抹掉官方记录来构造状态。

## 5. 内网操作命令参考

以下命令由内网模型在实现相应文件后执行；本次交付没有运行这些业务验证。先核对当前 scripts，不存在的命令不要硬执行。

### 5.1 环境与依赖

```powershell
Set-Location <内网nova-harness目录>
node --version
pnpm --version
pnpm install --offline --frozen-lockfile --store-dir <内网pnpm-store绝对路径>
```

桌面 Node 需满足当前 `^22.19 || >=24`；Hub 的最低版本较低不意味着桌面也能用 Node 20。pnpm 必须是当前 10.34.6。离线缺包时列出缺失包，不取消 frozen/offline 直接联网试。

### 5.2 Hub 测试和构建

```powershell
Set-Location <内网nova-harness目录>
pnpm exec vitest run packages/contracts/src/work-contract.test.ts packages/contracts/src/team-workflow.test.ts packages/core/src/work-resolver.test.ts
pnpm --filter @nova-cbb/harness-contracts run typecheck
pnpm --filter @nova-cbb/harness-core run typecheck
pnpm --filter @nova-cbb/hub-api run typecheck
pnpm --filter @nova-cbb/hub-admin run typecheck
```

这些测试名是 T01 对应的建议新文件；T00 若采用项目其他命名规范，实施记录写实际命令。数据库并发测试使用单独测试库，不借生产库跑 reset／清表。

Prisma 先在开发／测试库生成和验证新增迁移，评审生成 SQL；确认备份后才在目标部署运行现有 `pnpm prisma:migrate`。`prisma migrate dev` 不连接已有生产库。SQLite 本地领域迁移与 PG Hub 迁移分别处理。

### 5.3 更新共享引擎

在 Hub 构建需要的共享包及依赖后，再生成桌面 engine：

```powershell
Set-Location <内网nova-harness目录>
pnpm -r --filter @nova-cbb/harness-contracts... --filter @nova-cbb/harness-core... --filter @nova-cbb/harness-installer... run build

Set-Location <内网super-harness目录>
node apps/nova-enterprise/scripts/bundle-engine.mjs --from <内网nova-harness目录> --npm-root <实际npm-CLI分发目录>
pnpm --filter @deepseek-ai/dsh-nova-enterprise run typecheck
pnpm --filter @deepseek-ai/dsh-nova-enterprise run test
```

路径有空格时由执行者正确加引号；`--npm-root` 指含 npm package.json／bin 的分发目录，不是 npm registry 或 pnpm store。先按既有材料定位，不下载新 npm。

新增 `.spec.ts`／`.spec.tsx` 的真实服务组合与 UI 测试，用当前 Vitest 配置单独指定实际文件；现有 `run test` 的 Node runner 只覆盖其 glob，不可把未纳入的 spec 当作已运行。

之后运行企业包当前 bundle、制品 smoke 和必要桌面客户端构建，命令以项目已有脚本为准。`run typecheck` 可能产出类型引用文件，不等于已经生成可交付 Host／Client bundle。

### 5.4 本地运行与安装包

通过现有 DSH profiles 和桌面脚本运行，不执行包内 demo／SDK argv 旁路。完成开发验证才运行当前 `prepare:desktop` 与目标 Windows 打包脚本；不需要每个小改动都重做 exe。

如果只替换内网开发环境的源码，仍需在内网重新构建共享引擎、企业 Host／Client 和相应桌面资源，不能复制 TS 文件后继续运行旧 lib。

## 6. 真实内网试用脚本

准备一个非生产存量项目分支、可读写测试数据、至少两个不同权限的用户数据空间；真实管理员 Token 不作为全员默认配置。

1. 维护者发布四份样例工作和团队定义，先看 dry-run 全部引用通过。
2. 员工 A 打开项目，检查默认 MCP 安装、个人配置和连接；员工 B 不应看到 A 的 Secret／Run。
3. 创建“工单批量指派”需求，要求至少一次需求追问和一次失败返工。
4. 核对产品确认后才放行后端、后端验收后才放行前端。
5. 故意提交旧测试报告，必须拒绝；重新执行后再接受。
6. 在 accept-committing 附近关闭测试桌面，重启核对不重复建队／任务和业务写入。
7. 中途改一个 AC，只失效受影响产物；记录为何其他节点保留。
8. 查看最终 spec、diff、真实报告、未验项和交付摘要。
9. 关闭 workEnabled，旧 AI Hub、原角色、多选、原团队继续可用。

通过记录至少包含：Run ID、定义版本、代码基线、输入 revision、每个关键状态、产物 hash、检查回执、人工决定、恢复记录。不得把完整 Secret、客户数据或生产内容塞进演示截图。

## 7. 发布顺序

1. 备份目标 Hub 数据库和桌面企业状态；记录当前服务／Client／engine 版本。
2. 先部署兼容旧接口的新 Hub，加法迁移只新增定义表。
3. 部署含新 engine 和企业模块的桌面制品，workEnabled 仍关闭。
4. 只对维护者测试 Profile／数据空间开启，执行以上矩阵的关键项和真实试用。
5. 验证个人隔离、恢复和旧功能后，再按项目扩展使用范围。
6. 每次内容发布锁定版本，不在所有活跃 Run 上热换 Skill。

复用当前安装包更新、Hub 地址注入、私有源和内容安装机制，不在本任务里再做一套更新中心。

## 8. 回退与数据保全

- 功能回退：关闭 workEnabled，新运行停止；已有受管会话先暂停收敛再释放扩展，保留只读查看和导出。
- 桌面回退：只有确认没有活动受管 Run 后再降级；旧版不得强行打开不认识的本地域版本。保留备份，不删除新状态“修好启动”。
- Hub 回退：新增表可保留，旧服务不使用；不为了回退 drop 已存定义表。需要数据库恢复必须评估上线后新增其他业务数据，不能整库覆盖了事。
- 内容回退：切默认版本指针只影响新工作；已启动 Run 保留其定义快照。
- 外部动作：推送／创建工单／数据库改动各有原系统回退，不在桌面取消里虚构全局 rollback。

## 9. 最终交接记录模板

```text
交付日期和实施者：
Hub commit/dirty补丁标识：
Nova Agent commit/dirty补丁标识：
共享 contracts/core/engine 版本和hash：
DSH 公共 API 基线与兼容测试：
官方核心零新增改动证据：
新增定义与数据库迁移：
实际测试命令及结果：
真实内网MCP/模型/项目验证范围：
未验证项和上线阻塞：
真实工作闭环 Run 和回执位置：
关闭开关/恢复/回退演练：
用户操作与维护者文档：
```

## 10. 什么时候才算可以汇报完成

能够用实际记录证明：普通员工不懂 MCP／JSON 也能开始工作；正确的人／Agent 做正确任务；只有当前版本成果通过检查才交接；失败、变更、重启不破坏状态；个人凭据和运行互不泄露；既有架构和 DSH 核心未被修改。

还没有生产发布权限、业务岗位规范待确认、某个检查只能人工核验，都可以明确作为边界交付；但不能掩盖，或用“Agent 已完成”代替实际结果。
