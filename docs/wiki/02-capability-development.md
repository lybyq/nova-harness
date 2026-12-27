# 能力开发与发布规范

> 先把能力做好，再把“怎样下载、配置、加载”说明白。不要靠修改 Runtime 标签伪装兼容。

## 1. 选择正确的能力类型

| 要解决的问题 | 优先选择 | 典型交付物 |
|---|---|---|
| 教 Agent 需求分析、Nuxt、测试方法 | Skill | `SKILL.md`、参考资料、可选脚本 |
| 查询/操作 Jira、Wiki、数据库 | MCP | 可启动的 MCP Server 或远程服务 |
| 监听事件、注册工具、扩展界面和服务 | DSH Plugin | 已编译的模块与插件入口 |
| 一套插件与默认配置一起交付 | DSH Bundle | `package.json` 的 Bundle 声明与 patch |
| 多个已有 Skill 配给岗位 | Hub Role | RoleProfile，不必写插件 |

当前 GitLab 适配器发现 Skill 与 Plugin；npm 适配器按 MCP 建目录，不会将任意 npm 包自动识别为 Skill/Plugin。公共契约中的其他类型也不代表桌面已经支持任意加载方式。

## 2. 所有能力共同遵守

- 使用稳定、全局唯一的小写 ID，例如 `wiki`、`skill-company-nuxt`。npm 包名、Hub ID、运行工具名是不同标识。
- 使用可追踪版本，优先 SemVer；GitLab 使用不可变版本标签，npm 不覆盖已发布版本。
- README 写清用途、前置条件、权限、配置、验证、停用、数据目录和限制。
- 所有公网依赖、浏览器、Python wheels、模型文件应列清，内网提前准备；不能把“支持离线”写成启动时自动去公网下载。
- 配置中区分公开参数和秘密；仓库、Role、Skill、日志、错误文本不得携带实际账号密码或 Token。
- 输入来自网络、文件或模型时校验；错误提供稳定原因与处理办法，超时、取消和资源释放必须设计。
- 示例与新增导出使用中文 JSDoc 解释非显然行为。代码格式、类型和测试遵守目标仓库，发布产物不能依赖源码目录或开发机绝对路径。
- 原生插件是可信代码，不是自动沙箱。依赖许可证和再分发条件必须核对，不能删掉来源与许可说明。

## 3. Skill 开发教程

### 3.1 推荐目录

```text
skills/
  company-review/
    SKILL.md
    nova.manifest.yaml
    references/
    scripts/                # 可选，必须说明运行环境和副作用
```

Hub 支持配置范围内的根 Skill 和嵌套 Skill。清单默认路径为 `nova.manifest.yaml`，实际以来源 `manifestPath` 为准；多 Skill 仓库应为每个入口声明不同 ID。建议始终固定 ID，避免目录变更导致角色引用漂移。

### 3.2 内容怎样写

`SKILL.md` 顶部必须有可读取的 `name` 和 `description`；正文写“何时使用、输入、步骤、交付、验证、何时停止”。内容面向 Agent，不只是宣传文案。

```markdown
---
name: company-review
description: 在准备提交研发改动时检查需求、验证结果和交付风险
---

## 执行步骤
1. 理解用户目标，列出影响范围，不自动扩大任务。
2. 检查实现与可运行验证，区分已验证和未验证。
3. 输出改动摘要、验证结果、剩余风险。

## 限制
缺少业务凭据时要求使用者配置对应 MCP，不索取明文粘进报告。
```

参见可校验样例：[Skill](examples/company-review/SKILL.md)与[清单](examples/company-review/nova.manifest.yaml)。通用 Skill 可复用，但 Claude 专属命令、工具名、路径与 Hook 假设需要适配。只复制 Markdown 不等于所有附带自动化已运行。

### 3.3 配置与验证

Skill 的公开参数可能被追加进模型上下文。当前加载器不支持 Skill 密钥，因此不要将 `secret: true` 当作给 Skill 安全传 Token 的方式；敏感操作交给 MCP 或可信 Host 插件。验证名称、描述、相对引用、脚本依赖，再实际让 Agent 使用并核对交付结果。安装完成表示可发现，不表示模型每次必然选中它。

## 4. MCP 开发教程

### 4.1 程序自身要求

- 实现 MCP 协议，提供准确工具描述与 `inputSchema`；业务写操作明确说明副作用。
- 本地 Node MCP 提供 `package.json.bin` 和已构建入口；多个 bin 必须明确选择。Python/原生程序不能假定当前 npm 下载路径自动提供解释器和所有运行依赖。
- stdio 的 stdout 只写协议内容，日志写 stderr；支持正常退出、超时和取消。
- 服务端重新校验参数、身份、资源权限，数据库使用最小权限账号；不要把客户端角色当成最终业务授权。
- 不隐式读取旧 Claude 账号文件、共享开发机凭据或硬编码生产地址。
- 本地文件写入使用实例/项目数据目录，不写进不可变包 Store；内存、数据库和浏览器各自的并发行为需要单独验证。

### 4.2 谁来提供参数与指令

MCP 作者根据实现与 README 定义参数；Hub 维护者将其表达为配置声明。脚本不会扫描代码自动猜出所有 env，也不会从 `bin` 猜出 `serve --readonly` 等参数。启动后能发现的工具参数，与启动前的 Token 是两回事。

`novaHarness` 默认是 npm 包中的企业声明字段，实际读取字段可由来源 `manifestField` 配置。维护发生在发布前，随包版本分发，不需要员工每次安装编写清单。

完整样例见 [Wiki MCP package.json](examples/wiki-mcp-package.json)。关键片段：

```json
{
  "configuration": [
    { "key": "WIKI_URL", "required": true, "secret": false, "description": "Wiki 服务地址", "schema": { "type": "string", "format": "uri" } },
    { "key": "WIKI_TOKEN", "required": true, "secret": true, "description": "个人访问令牌", "schema": { "type": "string", "minLength": 1 } }
  ],
  "runtimeBindings": {
    "deepseek-harness": {
      "type": "mcp",
      "compatibility": ">=0.2.1-alpha.2",
      "configuration": { "transport": "stdio", "bin": "wiki-mcp", "args": [] }
    }
  }
}
```

兼容范围是示例，需要对目标运行时测试，不应无限写 `*` 当作验收。字段声明目前支持的表单类型与约束以 Desktop `catalog.ts` 为准，不支持任意 JSON Schema、条件表单和嵌套对象自动编辑。复杂结构可使用明确说明的 JSON/TOML 文本和受管文件映射，秘密仍通过引用传入。

### 4.3 现有脚本怎样使用

在 `nova-harness` 根目录，路径按实际项目修改：

```powershell
# 默认只校验。内置清单按准确 package.name 匹配。
pnpm exec tsx scripts/prepare-mcp-manifest.ts --package E:/ai/jira-mcp/package.json
# 明确写入，不运行 MCP、不发包、不修改版本号。
pnpm exec tsx scripts/prepare-mcp-manifest.ts --package E:/ai/jira-mcp/package.json --apply
# 新包使用自定义适配文件；样例必须先改成自己的真实包名、bin 和版本。
pnpm exec tsx scripts/prepare-mcp-manifest.ts --package E:/ai/wiki-mcp/package.json --manifest docs/wiki/examples/wiki-mcp-adapter.json
```

已有不同 `novaHarness` 声明时脚本拒绝覆盖。当前脚本固定写这个字段，因此来源改了 `manifestField` 时必须同时调整生成方式，不能认为它会自动跟随。它是本地 stdio npm 包适配工具，不是所有 MCP 传输/语言的通用生成器。

### 4.4 发布后的真实流程

1. 构建并本地用 MCP Client 验证；确认配置完整、日志无秘密。
2. 更新版本，检查打包内容，然后发布到批准的内网 npm 地址。实际发布使用维护者环境，不在文档中放 Token。
3. 核对来源的 scope、seedPackages 或索引包含准确包名，触发同步。
4. Hub 查看 ID、版本、制品与绑定；Desktop 安装，补个人参数，确认 active，再调用只读工具验证。
5. 记录验证版本与配置说明，再将能力引用进角色。

第三方包不一定需要修改源码，但当前尚无完整的 Hub 外置参数适配闭环；现有外置文件主要用于准备包声明。不要重发第三方包冒充原作者的同名版本，包装或镜像时保留来源与许可，并明确企业维护坐标。

## 5. DSH Plugin 开发教程

### 5.1 原生格式与职责

Host 插件要有 ESM 运行入口、`apply(ctx, config)` 等有效插件导出；当前 Hub 桌面路径还检查 `package.json.dsh`。声明依赖服务、配置校验、兼容范围，编译 TypeScript 后分发 JS 与必要资源。仅修改 `.claude-plugin/plugin.json` 不能变成原生插件。

Hub 管理插件若要让工具持续归属某个企业能力，优先使用现有 `ctx.harnessCapabilities.registerTool`；其内部负责注册、归属更新和卸载清理。这是 Nova 作者 SDK，不是所有原生 DSH 环境都天然提供。纯官方环境插件应使用官方工具接口，并按官方规则登记 disposer。

参见完整参考目录 [原生 Host 插件](examples/native-plugin/package.json)和[入口](examples/native-plugin/index.js)。示例只返回交付检查清单，不访问外部系统，不宣称已经完成真实检查。源码使用 `ctx.effect` / `ctx.on` 等管理副作用；不要遗留定时器、进程、监听器和全局对象。

### 5.2 配置与安全

业务参数经 Hub 声明生成表单，由 Host 将公开值和秘密映射成插件配置；不要将秘密写入 Client bundle。Host 插件/Bundle 是用户级可信进程扩展，当前不支持以项目作用域安装来宣称隔离。Client 入口需要官方构建与 Loader 流程，当前 Hub 不支持把仅有 Client 声明的包直接当 Host 模块动态导入。

### 5.3 GitLab 发布

将构建产物、package.json、README 和来源清单放进已配置的 Plugin 来源。根 `nova.manifest.yaml` 使用 `metadata.id`、配置声明与 DSH 绑定。提交并打版本标签，同步后验证。普通开发仓库可保留自己的构建脚本；桌面“开发与发布”的轻量文本上传通路有更严格限制，不接受任意 scripts/publishConfig，不能替代通用 CI 构建发布。

## 6. Bundle 开发与发布

Bundle 用 `package.json.dsh.bundle.patch` 指向配置补丁，声明/准备需要的依赖。补丁可以新增、修改、禁用插件条目。它不是另一种 MCP 协议，也不自动将裸 Skill 文件注册给 Agent。

完整样例见 [Bundle 包](examples/engineering-bundle/package.json)和[patch](examples/engineering-bundle/cordis.patch.yml)。它挂载包内一个纯官方事件插件，示例包不是公网现成包，需要发布和真实验证。当前 GitLab 通路可以收录声明 `dsh` 的包；Hub 公共类型仍为 `plugin`，Desktop 读取 Bundle 字段后调用官方 Plugin Manager。普通 Nova 企业扩展包本身不是 Bundle，不能仅因它有 Plugin 入口就拿去当 Bundle 安装。

## 7. Claude Plugin 迁移与验收

| 组件 | 迁移方式 | 验收点 |
|---|---|---|
| Skill / 资料 | 复用通用内容，替换平台专属假设 | 可发现、可读、引用有效 |
| Hook | 使用 DSH 事件或扩展点重接 | 触发时机正确、取消后无残留 |
| 子 Agent / 命令 | 映射到角色、团队或原生配置 | 职责与实际调用一致 |
| MCP | 复用 Server，转换配置 | 协议、账号、超时、权限有效 |
| 整套能力 | Skill / Plugin / Bundle 组合交付 | 启停、升级、回退均可验证 |

### 发布前检查清单

- [ ] 清单、包名、版本、ID 与制品一致，来源可信，许可证齐全。
- [ ] 无明文秘密，无隐式公网下载，全部运行依赖已准备。
- [ ] 必填/可选字段真实，缺配置不显示为 active。
- [ ] 正常调用、错误调用、超时、停用、重启、升级均有验证。
- [ ] 角色可见范围与后端业务权限分别验证。
- [ ] README 有使用步骤、故障处理、数据目录、兼容范围。

源码依据：`packages/contracts/src/capability.ts`、`packages/source-*`、`scripts/prepare-mcp-manifest.ts`；Desktop 的 `catalog.ts`、`runtime-provider.ts`、`publication.ts`、`capability-tools.ts`。安装与配置内部流程见[协作架构](05-collaboration-architecture.md)。
