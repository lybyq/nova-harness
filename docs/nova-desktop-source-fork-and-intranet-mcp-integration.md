# Nova Desktop：官方源码二次开发与现有内网 MCP 接入决策

日期：2026-10-07。状态：确定开发路线，尚未实施接线或完成真实 MCP 兼容验收。

定版修订：2026-10-09。用户要求的官方源码定制、社区功能、内网 Hub 安装与创作发布、角色与角色团队、既有能力适配、开放插拔及企业治理均为完整交付条件，不以“第一版／第二版”删除或推迟功能。下文的开发顺序只表示工程依赖，不表示缩减交付范围。

本文按用户要求固定桌面路线，优先于旧方案中“新建薄桌面壳／自行实现社区视图”的备选描述：直接基于官方 DeepSeek Harness 源码二次开发，复用原生能力，通过扩展接入 Nova 与社区模块。

## 1. 产品代码在哪里开发

保留两个职责清楚的仓库，不合并两套 workspace，也不重新写一套桌面应用。

| 仓库 | 开发内容 | 不承担的职责 |
| --- | --- | --- |
| 官方源码的 Nova 产品 Fork，建议工作目录 `E:\ai\nova-desktop` | 原生 `apps/desktop` 的品牌／安装／更新接线；原生 UI 扩展；Nova Hub、Role、配置、权限插件；选定社区组件的集成 | 不重新实现 Agent Loop，不内嵌 Hub 的 NestJS／Prisma／PostgreSQL |
| 已有 `E:\ai\nova-harness` | 继续维护 Hub API、管理员后台、能力／角色目录；复用 contracts、source-gitlab、source-npm、installer、secrets 等库 | 不另外建立生产 Electron 壳，不复制官方聊天与执行内核 |
| 已有 MCP／Skill／Plugin 仓库 | 保留各自源码、测试、版本与发布流程 | 不把所有 MCP 源码复制进 Desktop |

`E:\ai\nova-desktop` 是建议的新工作目录，本次未创建。现有 `E:\ai\deepseek-harness` 保留为官方检出和上游核对目录；也可在明确仓库远程与分支后用它作为产品 Fork 的检出，但不能把两处同时作为产品开发真源。

产品主仓库直接 Fork [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)，命名为 Nova Desktop 产品仓库；在其原生 `apps/desktop` 上开发。不要将 [ningbainb/deepseek-harness-desktop](https://github.com/ningbainb/deepseek-harness-desktop) 整仓作为产品主基线。社区工作台功能来源 [zhu1090093659/dsh-web](https://github.com/zhu1090093659/dsh-web)；需要修改时维护该组件仓库的 Fork。社区 Desktop 仓库保留作原生模块移植来源，不成为 Nova 的第二个运行宿主。

产品 Fork 保持官方完整源码和 Git 历史，配置官方 upstream 与自己的 origin；不提前删包来缩小源码。只交付桌面端与保留构建依赖的 Web UI 代码不冲突，最终安装包按桌面生产依赖闭包裁剪，不打包整仓库源码。版本先锁定再验收，不在运行时追随 `latest`。

新增模块遵循官方 workspace 的 `packages/*/*` 布局，例如 `packages/nova/nova-hub`、`nova-role`、`nova-config`、`nova-policy`、`nova-ui`、`nova-bundle`。这些是拟建目录；模块通过官方 Plugin／Provider／Preset／UI 扩展接口注册。

Hub 仓库的可复用库发布为精确版本制品后由产品 Fork 消费。开发联调可使用受控本地制品，但正式构建不得依赖任意机器上的 `..\nova-harness` 路径。

## 2. 社区版本直接复用，允许按需加入

社区完整工作台通过 `@linxin666/dsh-web-all` 聚合包接入官方桌面；它是社区发布的组合包，不是 DeepSeek 官方发布包。聚合包原生包含各功能依赖、逐行启停和配置，Nova 不重新实现这些界面。固定兼容的精确版本并镜像全部依赖到内网，企业覆盖层将公共目录、供应商、凭据与权限接到 Nova。独立组件可单独接入以获得独立版本和补丁，但必须遵循聚合包的替代规则，避免相同功能重复注册。[聚合包说明](https://github.com/zhu1090093659/dsh-web/blob/dev/packages/dsh-web-all/README.md)

2026-10-09 核对到社区 Desktop 的 package.json 固定 `@deepseek-ai/dsh@0.2.0-rc.2` 和 `@linxin666/dsh-web-all@0.4.4`。这是已发布社区产品的组合记录，不是 Nova 对该组合的验收结果。Nova 官方基线与聚合包必须共同锁定；官方升级后遇到不兼容时，更新或修补社区组件，不绕过兼容检查。

| 社区功能形态 | 直接复用方式 |
| --- | --- |
| 完整功能套件 | 复用 `@linxin666/dsh-web-all`；企业覆盖层配置启停并改接 Nova 服务 |
| 独立 DSH Plugin／Bundle | 安装原包精确版本，验证官方 Runtime／SDK 兼容后加载 |
| 社区 UI 插件 | 复用原视图与逻辑；只有 Hub、配置或权限接口不同才增加 Nova Bridge |
| 社区 Desktop Main／Preload 内的模块 | 从对应源码模块移植或提取，保留来源、许可及回归，不整仓覆盖官方宿主 |
| 需要改动的社区包 | 独立组件 Fork，发布明确的内部派生版本，避免和未修改原包同时注册 |

用户可在 AI Hub 添加／移除已经进入兼容目录的社区能力，不局限于默认预装清单。不得把“自由加入”解释成任意宿主代码无需检查就能执行；官方核心可复用，社区扩展也必须遵守企业权限和安装策略。

不同时加载两个插件市场、两个相同 UI Slot 或两个调度器。需要替换公共目录时，修改数据 Provider／安装接线，而不是仿造整个界面。宿主 Node 插件与外部 MCP 进程的隔离要求不同，元数据和隐藏 UI 都不能替代真实权限执行。

已核对的功能原包包括 `@linxin666/dsh-client-ui-task-board`、`dsh-client-ui-git-graph`、`dsh-client-ui-skill-explorer`、`dsh-client-ui-plugin-manager`、`dsh-usage`、`dsh-ssh`、`dsh-session-archive`、`dsh-client-ui-skin-center` 和 `dsh-remote-web-ui`。完整原包目录见 [社区模块清单](https://github.com/zhu1090093659/dsh-web/blob/dev/README.en.md)。任务看板、Git／Worktree、技能中心等复用其实现；插件目录和发布接线统一到内网 Hub；原生拓展坞或安装恢复等只存在于社区 Desktop 的能力按模块移植。官方已有托盘、更新等机制不重复装第二套实现。

## 3. 当前 Nova 代码能直接复用什么

本次源码核对确认：

- `packages/contracts/src/capability.ts` 已有 `configuration`、`secrets`、`runtimeBindings` 以及不可变能力版本描述；目前没有完整的桌面连接实例和配置表单实现。
- `packages/source-gitlab`、`packages/source-npm`、`packages/installer` 可作为现有来源解析、制品与安装基础。
- `packages/secrets` 已有 Windows DPAPI CurrentUser 存储，可用于桌面宿主保存凭据。
- `apps/cli/src/commands/local-state.ts` 的 Apply、Doctor 等仍直接构造 `ClaudeCodeRuntimeAdapter`；不能仅设置 runtime 名称就视为支持 DSH。
- 现有 MCP 编译主要把字符串配置转换成环境变量；需要新增显式参数、环境、Header 与配置文件映射，不能把所有字段都机械写成 env。
- 现有 npm 安装回执选择 `bin` 的第一个入口，缺少每项能力的显式 bin 和子命令；YApi／Memory／Nova UI Plus／MarkItDown 需要 `serve`，Jira 当前入口无参数进入 MCP 模式，这些必须分别声明。

需要新增的是 DSH Adapter 和 Nova 连接／配置／权限接线，不是第二套 MCP Client。外部 MCP 使用官方 `@deepseek-ai/dsh-mcp-client`，由它负责协议发现、调用和连接生命周期。[官方 MCP 文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.zh.md)

## 4. 已有 MCP 的源码核对与接入方式

以下版本是本机源码 package.json 版本，不是已经核对过的内网 npm 发布版本。GitLab MCP 尚未定位，不能以 GitHub MCP 冒充。

| 本地 MCP | 确认入口 | Nova 首选方式 | 配置重点 |
| --- | --- | --- | --- |
| `E:\ai\yapi-mcp`，`@nova-cbb/yapi-mcp@0.1.0` | `dist/cli.js serve` | 原包 stdio，直接接官方客户端 | `YAPI_MCP_REGISTRY_PATH` 指向 Nova 生成的 registry；地址、项目映射；Cookie token／UID 或项目 Token 独立保存 |
| `E:\ai\memory-mcp`，`@nova-cbb/memory-mcp@0.1.0` | `dist/index.js serve` | 原包 stdio；默认本地 JSONL | `NOVA_MEMORY_HOME`、默认项目与 scope、显式写入、禁 Secret；PostgreSQL 模式额外注入连接凭据 |
| `E:\ai\mcp\nova-ui-plus-mcp`，`@nova-cbb/nova-ui-plus-mcp@0.1.0` | `dist/cli/index.js serve` | 原包 stdio＋已发布组件索引 | `NOVA_MCP_CONFIG` 支持独立配置路径；索引／缓存路径；本地 mirror 或 GitLab 模式，后者需只读凭据 |
| `E:\ai\markitdown`，`@nova-cbb/markitdown-mcp@0.1.0` | `dist/cli.js serve` | 原包 stdio，本机转换 | `MARKITDOWN_MCP_CONFIG_PATH`、`MARKITDOWN_MCP_WORKSPACE`；文件范围、URL 白名单、OCR／音频依赖 |
| `E:\ai\jira-mcp`，`@nova-cbb/jira-mcp@1.0.0` | `dist/cli.js`，无子命令且 stdin 非 TTY 时进入 MCP | 原包 stdio，env 注入 | `JIRA_BASE_URL`、`JIRA_USERNAME`；`JIRA_API_TOKEN`／`JIRA_PASSWORD` 二选一；读写工具分权 |
| `E:\ai\dbhub`，本地包名 `dbhub@0.22.6` | `dist/index.js --transport stdio --config <path>` | 默认 stdio；统一运维场景部署鉴权 Gateway | TOML 多连接、凭据引用、证书、工具级 `readonly`／行数上限；实际数据库账号权限同时限制 |
| 用户提到的 GitLab MCP | 未定位独立源码／准确包坐标 | 确认后按 stdio 或 Streamable HTTP 接入 | 服务地址、Token、仓库范围、读写工具；其业务 Token 不等同 Hub 下载源码使用的 Token |

这里的“直接接入”指复用标准 MCP 服务，不表示已通过真实连接验收。上述本地自研包的 package.json 未提供 `novaHarness` 元数据；可以先在 Hub 维护接入描述，不必为了目录展示修改每个包。后续允许作者随包发布相同的版本化元数据。

## 5. 哪些初始化方式不要复用

现有多个包的 `init` 面向 Claude，会写 `.mcp.json` 或 `.claude.json`。Nova 安装时不运行这些命令，也不覆盖旧客户端的配置或凭据；直接调用 `serve`／服务入口，由 Nova 完成配置生成和凭据注入。

README 写“给 Claude Code 使用”不意味着 MCP 协议本身依赖 Claude。需要区分服务协议、客户端配置辅助命令、客户端专用提示词／Hook。前者直接复用，后两者按官方 DSH 支持方式迁移。

可提供用户确认后的旧配置导入：只读解析 → 预览能力／普通配置 → 明确选择是否迁移凭据 → 保存 Nova 连接 → 测试。不能静默读取全部账号或删除旧配置。

## 6. 一个包，多个连接实例

Hub 中的能力版本保存包来源、精确版本、integrity、bin／启动参数、配置 schema、凭据槽、角色权限建议。Desktop 的 Binding 保存用户／Workspace 的普通配置与凭据引用，不保存实际密码到角色文件。

安装包一次，不同项目建立独立连接：例如“CRM Jira／测试 Jira”或“开发数据库／测试数据库”。凭据在 Host 解密后只注入该 MCP 的进程 env 或请求 Header，不写入日志、Renderer 读取 API、RoleLock 或共享配置。

配置入口固定为：

```text
AI Hub → 搜索 → 安装
              ├─ 配置已齐全 → 握手／发现与安全测试 → 可用
              └─ 缺必填值 → 打开配置表单 → 保存并测试 → 可用

AI Hub → 已安装 → 能力详情 → 配置／连接／权限／诊断
项目 → 集成 → 选择当前项目的连接实例
角色 → 能力列表 → 绑定连接实例
```

不是所有能力都能跳过配置。无凭据且有可用数据的 Skill／Plugin／本地 MCP 可以直接用；Jira、YApi、数据库等至少需要一次授权，除非组织已提供可用的个人授权或 Broker。

官方当前 MCP Client 使用 `stdio` 与 `streamable-http`，不是照搬 Claude 的 `mcpServers` JSON。远程 MCP 若只支持旧 SSE，应升级传输或增加明确桥接，不把 URL 配置成 Streamable HTTP 就声称兼容。[官方传输字段](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.zh.md)

## 7. 各 MCP 必须处理的边界

### YApi

Nova 生成与实际 registry schema 匹配的普通配置文件，Token 经引用和 env 注入。项目列表是连接配置，不自动证明资源授权；真正可读范围仍由 YApi 服务端账号权限限制。现有服务设计只读接口文档，保留这个边界。

### Memory

默认复用 JSONL，不强制所有人连接中心数据库。按用户／Workspace 分开数据目录与实例；现有默认 scope／project 是分类配置，不应当作多用户安全隔离。原先放在 `CLAUDE.md` 的召回规则通过官方项目指令或 Nova Role 注入，不改变 MCP 的工具协议。记忆不是账号存储，不允许保存 Token／密码。

### Nova UI Plus

包安装成功不等于组件事实数据就绪。优先在组件库 CI 生成并发布固定版本／commit 的索引，Desktop 下载索引即可查询，避免要求每位用户克隆整个组件库。源码查询若仍依赖 mirror 或 GitLab 权限，单独配置和标明限制；索引可查询与源码可读取分别检测。缓存／索引写入 Nova 管理的可写目录，不写安装目录。

### MarkItDown

本地代码是 Node.js／TypeScript 的 `@nova-cbb/markitdown-mcp`，不是要求 Desktop 安装 Python 的那一套实现。普通文档转换先复用已有能力，OCR、音频模型、原生依赖和离线资源独立验收；缺资源时明确显示具体能力未就绪，不能把全格式都显示为已可用。进程按 Workspace／Binding 配置隔离，避免跨项目沿用文件权限。

### Jira

无参数 stdio 模式直接复用，不执行 `jira init`。现有配置加载会读取用户级 Jira 配置并叠加 env；为避免遗留密码／认证方式串入新连接，先增加明确的 env-only 或独立 config-path 模式，再作为生产级多 Binding 支持。已有只读和写入工具需要在 Nova 工具执行时分权，并与 Jira ACL 共同限制。

### DBHub

本地 README 明确提示 HTTP 默认绑定 `0.0.0.0` 且自身不鉴权，因此默认用 stdio。需要中心部署时加身份校验、租户／连接授权和网络边界，不裸露接口。当前版本 `readonly` 是 TOML 的工具级字段，旧 `--readonly` 已拒绝；同时使用数据库只读账号，不能仅依赖提示词或 SQL 检查。TOML 支持环境变量引用，密码不放启动参数。核对 Node 最低版本与数据库驱动／原生闭包。

### GitLab

先确认实际包名、版本、服务入口和认证字段；本次检查未定位，`E:\ai\github-mcp` 也不能替代 GitLab。克隆／提交本地代码优先复用官方 Git／Shell；读 MR、Issue、Pipeline、成员等平台资源通过 GitLab MCP。写操作单独审批并限制 Token scope。

## 8. Role 与内网接入

建议首批角色：前端角色组合 Nova UI Plus MCP＋对应 Skill＋YApi＋只读 Jira／GitLab；测试角色组合 Jira 测试工具＋YApi＋经授权测试数据库；后端角色组合 YApi＋只读 DBHub＋GitLab。Memory、文档转换作为按需公共能力，不给每个会话加载全部工具。

RoleLock 固定能力版本、连接 ID、普通配置 revision 和有效权限。官方 Preset 与 Agent Scope 承载角色能力，Nova 控制能力选择与企业政策。不同 Workspace 的账号不得被全局 MCP 连接混用；只在工具列表隐藏写工具不算执行授权，直接调用也必须被拒绝。

角色团队纳入完整交付，不用多个角色的能力并集代替多个 Agent。TeamProfile 保存负责人、成员 RoleLock、任务依赖、模型策略、预算与交付条件；Nova Team Adapter 复用官方团队／子代理能力，增加成员角色绑定、逐成员工具授权和 Workspace 连接隔离。官方 Team 目前是共享 checkout 的实验机制，默认子代理继承父方组合；独立角色能力与独立 Worktree 执行需要额外 Provider／执行环境接线，不能声明官方已原生实现。代码写入支持受控共享目录协调或独立 Worktree，完成 diff 检查、测试、人工确认与合并；不以自然语言角色提示代替文件／工具权限。

能力创作发布同样纳入完整交付：Agent 生成项目 → 本地测试与发布预览 → 提交 GitLab 分支／MR → CI 构建与校验 → 按组织政策审核 → 发布私有 npm／版本化 Skill 制品 → Hub 收录。Desktop 通过受限发布服务操作，生产发布凭据在受控服务／CI 中，不交给模型任意使用。角色、团队、能力版本和配置 schema 分别版本化；已发布版本不可原地覆盖。

本地 MCP 只在内网电脑／VPN 可达环境调用内部系统。外网开发使用合成 Fixture 或 Mock MCP，不把真实内网凭据、域名与业务数据带到外网；通用代码和源码仓库不能证明内网已修改版本也兼容。内网导入前核对各包的真实发布版本与改动清单。

## 9. 实施顺序和完成标准

完整交付需要同时满足：

- 官方源码定制桌面可安装、启动和更新，Nova 数据与应用身份独立。
- 社区功能原包真实加载并与 Nova Hub／企业策略连接；宿主特有模块完成移植验证。
- Hub 搜索、精确安装、配置表单、凭据、状态、升级与卸载形成完整闭环。
- 用户可创建／修改／共享角色和角色团队，成员授权、连接与文件写入边界有执行测试。
- 既有 MCP／Skill／Plugin 逐项有适配清单和真实测试结果，不能把 Claude 专用插件默认为兼容。
- Agent 可协助创建能力并通过上述流水线发布；发布失败可定位和重试，不产生虚假的 Hub 可用版本。
- 开放本地扩展入口、作者模板、配置 schema、依赖／兼容检查与真实生命周期管理。
- 内网无公网运行、企业 CA／代理、审计、诊断、安装恢复、依赖镜像与版本升级经过验收。

下面是实现这些条件的依赖顺序，不是分版本交付或可选的缩减清单：

1. 固定官方源码 Fork 与发布基线，先让原生 `apps/desktop` 启动；只改品牌、数据目录、更新源和 Nova Bundle 接线。
2. 接入一个本地事实型 MCP：Nova UI Plus，使用测试索引，验证真实握手、工具发现与调用。
3. 接 YApi Mock，完成 npm 精确安装、配置表单、凭据存储和 `serve` 参数生成。
4. 接 Jira、Memory、MarkItDown；补独立连接配置、范围隔离、依赖探测和写操作审批。
5. 接 DBHub 测试数据库和确认后的 GitLab MCP；验证只读拒绝、错误凭据、撤销、超时和重连。
6. 集成社区聚合包／独立原包与宿主模块，完成冲突消解和 Nova Bridge；实现角色团队、独立成员权限与 Worktree 执行接线。
7. 实现能力创作发布、作者工具和扩展生命周期；内网验收真实 YApi／Jira／GitLab／数据库、团队和发布流水线，完成离线安装及全部依赖镜像；不要求运行时访问公网。

第一条用户路径：选项目 → 选前端角色 → 自动加载组件事实＋技能 → 未配置 YApi 时打开表单 → 测试成功 → 官方 Agent 调用原 MCP → 按真实接口开发。

本次只检查源码并修订设计，没有启动 MCP、访问真实服务、读取账号配置、创建产品 Fork 或修改上述 MCP 源码。
