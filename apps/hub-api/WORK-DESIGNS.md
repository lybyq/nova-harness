# Hub 工作设计服务

先看 [角色、场景与团队的图形化配置](GRAPH-GUIDE.md) 和 [AI 规划接口及会话网关](AI-PLANNING.md)。本轮沿用工作设计表。流程语义随发布版本存入数据库，个人画布布局保存在当前浏览器。

现有 RoleProfile 提供可用能力。场景描述一次交付，团队用有向无环图组织多个已发布的场景。角色、场景、团队均可单独保存，只有已发布且依赖仍可用的计划进入 Nova 桌面和 SuperAgent 目录。

## 部署

1. 在内网对应版本的测试库备份并核对已有迁移历史。若已有自己的场景、团队表，先核对命名和字段，逐项映射后重新预检。此迁移只新增 work_designs 与 work_design_releases 两张表，不改内网角色，也不会导入旧表。
2. 设置 DATABASE_URL 后，在 Hub 仓库根目录运行 `pnpm run prisma:generate` 和 `pnpm run prisma:migrate`。运行 `pnpm --filter @nova-cbb/harness-contracts build` 和 `pnpm --filter @nova-cbb/hub-api build`，通过原有 Hub 部署流程更新运行中的 API 和管理端。
3. 角色、解析与工作设计统一读取未删除的 capability_versions，尊重推荐版本和运行时覆盖。如果旧目录只有 capabilities.effectiveData，先用现有来源同步流程补齐版本表和运行时绑定。预检发现缺失版本会暂停发布。
4. 仅本机预览时将 `NOVA_HUB_HOST` 设为 `127.0.0.1`。该变量留空时沿用原监听地址。部署时启用 `NOVA_HUB_AUTH_ENABLED=true`，在服务端注入独立的 `NOVA_HUB_DEV_TOKEN` 管理凭据和 `NOVA_HUB_READER_TOKEN` 只读凭据。沿用旧版关闭鉴权的配置会放开所有管理调用，禁止在共享网络这样部署。
5. 只读凭据仅允许 GET /designs/catalog 和 GET /roles?view=published。需要其他权限的安装器仍走原有受控渠道。令牌由客户端随 Authorization Bearer 请求头发送。当前管理员身份统一记为 hub-admin，接入统一身份前应结合已鉴权网关保留个人操作记录。禁止把凭据、原始会议内容或未授权数据写入可共享的设计正文。

## 配置中心与模型

从管理端「工作设计」进入 /design，旧地址 /roles 进入角色页。保存草稿仅供管理员继续编辑。「保存并预检」检查角色、能力、版本和团队依赖，核对具体计划后再确认发布。发布前明确工作区编辑权限和审批职责。试匹配按已加载的已发布目录试算，未命中或分数相同时需人工选择。可用历史版本生成新草稿。没有可用的启动 Skill 时先在角色中启用并发布。

Nova 和 SuperAgent 执行端应使用独立的 `NOVA_HUB_RUNTIME_TOKEN`，允许读取已发布角色与计划、查询能力目录、读取能力和 README，以及调用 POST /resolve。纯目录订阅者使用 `NOVA_HUB_READER_TOKEN`。运行时、只读与管理员三种凭据必须各不相同。管理端收到 401 或 403 时支持页面内存中的临时授权，刷新会清空。生产建议通过受信登录代理和权限校验接入，网络层限制管理接口及来源。

AI 起草为可选功能。仅在启用 Hub 鉴权时设置 `NOVA_DESIGN_MODEL_URL` 为管理员核准的 HTTPS Chat Completions 完整端点，设置 `NOVA_DESIGN_MODEL` 为模型标识，必要时注入 `NOVA_DESIGN_MODEL_TOKEN`。模型服务需支持非流式 JSON 对象输出。场景只发送目标和角色候选能力的编号、名称、类型。团队发送目标和已发布场景的编号、名称、简要说明。输入中不要包含凭据。模型超时、响应超限、无效引用、申请写入权限均不会保存。管理员可以改用模板。发布和实际执行都需另行确认。

工作区写入必须由配置者在每步显式勾选。Skill、MCP 和已注册的插件动作可在步骤选择。Agent、Hook、Policy 和 Pack 随角色解析并锁定，不能直接作为受管步骤的工具。只为企业批准的动作配置名称映射。当前试匹配与 SuperAgent 使用名称、触发词及排除词，不能替代授权判断。AIDD 表示按步骤让 AI 参与工作，SDD 与 TDD 的交付要求由具体项目中心和 CI 核实。

## 将个人工作台接到 Hub

内置挂载按当前成员和项目授权连接个人工作台、蓝信会议助手和 SuperAgent 受管派单。个人工作台按项目同步 Jira、GitLab MR、项目中心任务，核对 Wiki 页面标题与版本后可引用到工作单。派单负责人选择已发布方案并确认建单，继续在项目中心分配人员和审批。名单扩展示例见工作台源码 `examples/managed.md`，会议配置见 `examples/meeting.md`。统一登录、自定义画像正文或旧版研发目录可保留 `mountIntranet`。两种入口都使用 `/api/nova-dev-workbench`，只能注册一处。受管模式沿用 `/api/v1/designs/catalog`，不维护第二套角色、场景、团队目录。

先在 `nova-dev-workbench` 目录安装锁定依赖并运行 `pnpm run build`。把目录及 lib 下的所有分块、package.json 和运行依赖 zod 部署在服务端的只读位置。使用支持 node:sqlite 的 Node 22.19 以上的 22.x 或 Node 24 以上版本。Hub 启用鉴权后，同时设置以下三个绝对路径。未设置时不挂载，设置不完整、配置冲突或启动读取失败将阻止启动。

| 环境变量 | 内容 |
| --- | --- |
| NOVA_WORKBENCH_ROOT | 包含 lib/hub.js 的工作台根目录。服务会执行该目录中的程序，仅允许受信部署系统写入。 |
| NOVA_WORKBENCH_DIRECTORY | 由服务器名单生成的 UTF-8 JSON 文件，见下例。运维以原子替换方式更新，每个新请求读取独立快照。撤销流程同时处理项目中心未完订单与已领取的桌面任务。 |
| NOVA_WORKBENCH_DB | 本服务独占的 SQLite 文件。目录提前创建，备份时包括 WAL 或使用在线备份。不得复用 SuperAgent 状态库或旧版任务库。 |

```json
{
  "members": [
    {
      "gitlab": { "user": "dev" },
      "jira": { "user": "jira-dev" },
      "tokenSha256": "<个人随机令牌的 64 位小写十六进制 SHA-256>",
      "devices": [{ "id": "dev-pc", "tokenSha256": "<独立设备令牌的 SHA-256>" }],
      "projects": [{ "id": "orders", "develop": true, "approve": false, "review": false }]
    }
  ],
  "projects": [
    {
      "id": "orders", "name": "订单系统",
      "center": "https://project.example.internal/nova-center",
      "proxyTokenEnv": "NOVA_WB_ORDERS_PROXY",
      "git": {
        "gitlabApi": "https://git.example.internal/api/v4", "gitlabProject": 12,
        "branch": "main", "requiredJobs": ["unit-test"], "profile": "orders",
        "tokenEnv": "NOVA_WB_ORDERS_GIT"
      }
    }
  ]
}
```

该示例只展示一个开发者。根据项目完整补齐调度、开发和独立评审人员，分配对应权限。在项目中心的成员、设备、阶段角色和审批名单同步登记。未启用画像时两端都删除 `profile`。端点与令牌变量只能由管理员配置，确保访问目标受网络策略约束。凭据变量必须以 `NOVA_WB_` 开头，GitLab 令牌只授予项目只读访问，项目代理凭据与 SuperAgent `center.workbench.hubProxyEnv` 的变量值一致。个人、设备和各项目代理令牌独立随机生成，至少 32 个可打印非空格 ASCII 字符。拒绝同名映射、重复设备、重复人员或设备摘要和重复项目。禁止把明文写入名单或仓库。

员工桌面设置 `NOVA_DEV_WORKBENCH_URL=https://hub.example.internal/api/nova-dev-workbench`，签发 `NOVA_DEV_WORKBENCH_USER_TOKEN` 和单独的 `NOVA_DEVICE_TOKEN`，按 SuperAgent 说明配置 `NOVA_DESKTOP_CONFIG`。网关仅转发精确的 GET/POST 地址，保留 Authorization、Content-Type、x-nova-workbench-version、x-nova-managed、x-nova-personal 与 x-nova-device-token，不记录这些凭据和请求体。个人凭据独立于 Hub 管理及运行时令牌。管理端、工作台 Host 和客户端需要配套部署，Host 发送 `x-nova-managed: 1` 后个人仪表盘应返回 `managed: true`。该入口使用协议 2，限制 JSON 请求体 128 KiB。桌面依赖的订单查询、领取、心跳和回执仍由 SuperAgent 的项目级队列持久化。

测试时在 Hub 根目录为 `NOVA_TEST_WORKBENCH_ROOT` 设置上述编译包根路径，为 `NOVA_DESIGN_TEST_DATABASE_URL` 设置已迁移的独立 PostgreSQL 库，然后执行 `pnpm exec vitest run apps/hub-api/src/workbench`。未配置对应依赖会跳过相应联调测试。

## 调用顺序

所有地址均相对于 `/api/v1`，字段以 `packages/contracts/src/design.ts` 为准。

|接口|行为|
|---|---|
|GET /roles|管理端读取原有角色。新建传 expectedRowVersion 为 0，覆盖时传读取到的 rowVersion。旧客户端未传时沿用原行为。角色发布可同时锁定 expectedVersion、expectedChecksum 和 expectedRowVersion。|
|GET /designs/roles/:id|读取已发布角色继承后的可直接装配能力，按必选、推荐、可选分组。禁止项不进入候选。|
|GET /designs|列出最新设计草稿和当前发布版本。|
|PUT /designs/:id|传 document 和 expectedRevision。新建传 0，此后传上次响应的 revision。保存不改变发布目录。|
|POST /designs/preview|传 document。返回 valid、issues、warnings 和合法时的 plan。使用真实版本和当前角色校验，无工具调用或外部写入。|
|POST /designs/:id/publish|传 expectedRevision 和预检得到的 expectedChecksum。服务端复查全部引用，在同一事务中写入发布指针、版本记录和审计。|
|GET /designs/:id/history|查看历史 document 和 plan。回退时保留历史内容，换新版本号，重新保存、预检和发布。|
|GET /designs/catalog|读取 revision、plans 和 blocked。后续带 revision 参数轮询。若 unchanged 为 true，保留上次成功快照。其他成功响应整体替换目录，即使 plans 为空。|

版本或并发冲突返回 HTTP 409。保留本地草稿并重新读取，核对差异后再提交。校验失败时处理具体步骤、能力或引用错误。网络失败或读取失败时标记上一次同步时间，要求具备有效授权和版本的执行不得使用过期缓存。

## 能力与执行

角色必选和推荐能力按原解析器装配，可选能力只在选作入口技能或步骤能力时装配。传递依赖和推荐安装项均不能代替步骤授权。入口必须为角色许可的 Skill。发布指纹包含继承角色、权限、清单内容和步骤信息。团队保存已发布场景的具体版本，场景升级不会替换既有团队内的指针。角色绑定、运行时支持或清单变化导致重新编译不一致，受影响的计划从可用目录转入 blocked。需复核后依次重新发布受影响的场景和团队。

运行端依据工作单、计划摘要、节点、步骤和尝试次数保存进度。每个节点都需要明确人审，reviewer 是职责描述，审批权限由接入方根据身份和项目复核。运行端需检查资源权限、实际安装版本、设备兼容性及工具参数，执行重试前先核实上次操作的副作用。rules、practices 和模型指令需要对应的执行检查器，纯文本规则本身无法拦截工具、验证测试或强制工程标准。

## 验证

设置独立的 `NOVA_DESIGN_TEST_DATABASE_URL` 指向已完成迁移的测试 PostgreSQL，然后在仓库根目录运行 `pnpm exec vitest run apps/hub-api/src/designs apps/hub-api/src/auth apps/hub-api/src/roles apps/hub-api/src/resolve`。数据库测试仅在显式指定测试地址时运行，使用唯一编号并清理自己创建的测试记录。不允许指向生产库。

## 在受保护的 CI 强制检查 NestJS 工程

后端场景的检查步骤可要求通过 `verify-nest-service`。平台管理员将 `scripts/verify-nest-service.mjs`、策略文件和流水线定义放入独立、受保护、只读的工具目录。把任务设为合并前必需检查，将同一提交 SHA 的流水线状态和结果作为交付证据。Hub 在设计阶段只定义交付要求，运行此检查及阻止合并由接入项目的 CI 负责。

以下为本地 Hub 仓库验证样例。示例值对应本地环境，内网必须改为已验证的实际组合。由管理员在可信制品库取得 TypeScript 精确版本及其 `lib/typescript.js` 文件 SHA-256，严禁从待检分支动态提取摘要来充当信任基线。

```json
{
  "node": "22.20.0",
  "nest": "11.1.28",
  "typescript": "5.9.3",
  "typescriptSha256": "3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675",
  "lockfile": "pnpm-lock.yaml",
  "serviceDir": "apps/hub-api",
  "tsconfig": "tsconfig.json",
  "entry": "src/main.ts",
  "startScript": "start",
  "startCommand": "node dist/main.js",
  "requiredFlags": ["noUncheckedIndexedAccess", "experimentalDecorators"]
}
```

```sh
node /trusted/verify-nest-service.mjs --root /checkout --policy /trusted/nest-baseline.json
```

成功返回一行 JSON、精确版本和锁文件摘要，退出码为 0。检查失败或缺少关键证据时返回非零退出码。策略路径在仓库外，serviceDir 相对于仓库根目录，entry 和 tsconfig 相对于服务目录。使用正斜杠，独立仓库可设 serviceDir 为点号。Node 取本次 CI 进程的实际版本，生产镜像也需单独校验运行版本。Nest 同时核对已安装的 @nestjs/core 和 @nestjs/common。只支持仓库中的 node_modules 布局、npm v2/v3 的 package-lock.json 或 pnpm 的 pnpm-lock.yaml。锁文件检查核对关键版本标识，完整依赖树仍需冻结安装。高约束基线可将整份锁文件的批准摘要写入 lockfileSha256。

服务工程所带的 TypeScript 经 SHA-256 核实后，从仓库外临时目录的独立副本解析继承配置及入口语法树。核对 strict 及其子项、禁用 noCheck、确认入口纳入编译、检查启动脚本与直接启动流程。支持有且仅有一个监听调用的标准模板，使用顶层 await 或直接调用的无参 async 函数，常量接收 `await NestFactory.create(...)` 并调用同一对象的 listen。允许 Nest 默认适配器和显式 ExpressAdapter。自定义工厂、动态加载及多监听项目需要另行审核和检查器。静态检查无法保证动态业务行为、构建产物及生产启动命令一致，需在独立沙箱补充完整构建、启动与回归测试。

**执行隔离。** 检查器不运行待检服务、包入口、生命周期脚本或 tsconfig 插件。工作区使用新鲜、只读的受限挂载，外部源码和依赖不能在宿主机执行。由 CI 在独立、可销毁、无生产凭据的沙箱内预置冻结依赖，禁用安装脚本、工作区自定义加载器、非受信配置及钩子。使用可信 Node 和进程环境，启动前清空外部可控的 NODE_OPTIONS、NODE_PATH、预加载项，临时目录置于检出目录之外，并限制网络和资源。不要使用待检项目的包脚本启动检查器。工具维护者可在可信工具仓库运行 `node --test scripts/verify-nest-service.test.mjs`。
