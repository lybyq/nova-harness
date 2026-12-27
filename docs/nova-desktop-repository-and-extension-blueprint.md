# Nova Desktop 仓库、社区能力与开放扩展实施蓝图

> 日期：2026-10-07。本文是总体实施方案第 27 节的展开说明。
> 状态：开发设计，尚未实现。目录、SDK、API、Manifest V2 和命令示例均为待落地契约。
> 路线修订：按用户要求固定为官方 DeepSeek Harness 源码 Fork 二次开发。本文“在 nova-harness 新建桌面壳”等备选不再采用；仓库职责和现有 MCP 接入以 [源码二次开发与内网 MCP 决策](nova-desktop-source-fork-and-intranet-mcp-integration.md) 为准。插件、配置、角色与权限设计仍可复用。
> 实际开发根目录：`E:\ai\nova-harness`。
> 官方源码核对目录：`E:\ai\deepseek-harness`。

## 1. 固定架构与开发位置

采用“官方 DSH Runtime + Nova 产品主仓库 + 可独立发布的能力仓库”。社区功能进入 Nova 的组件目录，不要求以社区 Desktop 为主仓库。

- Nova 自有 Desktop、Hub、Role、UI、配置、权限、凭据和审计，在当前 `nova-harness` 开发。
- 官方 DSH 完整源码保留为镜像和升级验证输入；需要源码构建时，从精确 tag 创建补丁分支。
- 社区源码按需单独克隆或镜像，仅在需要阅读、修改、构建组件时使用。
- 业务团队的 MCP、Skill 和 Plugin 放在独立 GitLab 仓库，发布制品后进入 Hub。它们不需要进入 Nova 主仓库才能安装。
- 产品主仓库可同时交付 Desktop 和 Hub API；最终用户只使用 Desktop。Hub 服务部署在内网服务器，不嵌入 Electron。

建议工作区：

```text
E:\ai\
├─ nova-harness\                   # Nova 产品开发、集成和发布
├─ deepseek-harness\               # 官方源码镜像、验证和小型 Patch
└─ community\                     # 可选，实际需要时才克隆
   ├─ dsh-web\                    # 社区单插件源码
   └─ deepseek-harness-desktop\    # Desktop 特有能力参考
```

`community` 是工作区路径，不是 Nova 产品仓库的子目录。构建不得引用 `..\community` 或 `..\deepseek-harness` 源码；依赖通过精确版本制品交付。上游临时验证工作区也不进入用户安装包。

### 1.1 桌面壳的实际落地选择

Nova 需要持有应用 ID、Home、安装器、更新源和企业扩展接线。“自己持有 Desktop”不表示重新编写所有官方窗口和启动逻辑。

首先验证官方发布包/SDK是否能直接承载 Nova Bundle 和原生集成；能满足时，在 `apps/nova-desktop` 实现薄桌面壳。若官方 Desktop 的启动或打包接线尚不能从发布包复用，则沿用官方 Desktop 源码，并把品牌、Home、Profile、更新和打包改动保存在官方镜像的受控 Patch 分支；Nova 业务包依旧在主仓库开发并发布，再由源码构建消费。

这两种交付方式是实现选择，不改变 Nova 业务代码归属。先用原型验证扩展接口，再固定一种发布路径，避免同时维护两套生产安装器。

### 1.2 版本与环境

沿用总体方案中的官方 `dsh-v0.2.0-rc.2` 作为待验证候选，而不是声称它已经通过 Nova 验收或永远是最新版本。

`runtime-lock.json` 应保存精确 DSH tag/commit、npm integrity、生产依赖图摘要、Node/Electron 版本、Nova Bundle 版本、社区组件版本和补丁记录。构建和运行均不得临时解析 `latest`。

当前 Nova 根目录要求 Node `>=20.18`，但 DSH 对 Node 有更高要求。Desktop 开发/CI 首先按目标 DSH 的 engines 选择一个支持的 Node 24 精确版本；是否提高整个主仓库 engines，必须先确认已有 Hub 构建通过。Node 版本与 Electron 内置 Node 版本分别记录。

## 2. 主仓库目录与已有代码复用

当前工作区 `pnpm-workspace.yaml` 只匹配 `apps/*` 和 `packages/*`。因此新包优先使用平铺目录，避免照抄嵌套 `packages/nova/*` 后未被 workspace 发现。

```text
nova-harness/
├─ apps/
│  ├─ nova-desktop/               # 新增，Electron Main/Preload、构建和恢复
│  ├─ hub-api/                    # 已有，目录/制品/角色/策略控制面
│  ├─ hub-admin/                  # 已有，仅管理员后台
│  ├─ mock-server/                # 已有，外网开发替代内网依赖
│  └─ cli/                        # 已有，后续增加作者工具，非用户必要入口
├─ packages/
│  ├─ contracts/                  # 已有，能力/角色/制品/Binding V2 契约
│  ├─ core/                       # 已有，解析/计划/覆盖层，保持 Runtime 无关
│  ├─ shared/                     # 已有，错误/摘要/通用代码
│  ├─ source-gitlab/              # 已有，GitLab 精确来源解析
│  ├─ source-npm/                 # 已有，私有 npm 精确来源解析
│  ├─ installer/                  # 已有，制品下载/验证，不独占 DSH Profile
│  ├─ secrets/                    # 已有，DPAPI/Vault，在 Host 使用
│  ├─ runtime-claude/             # 已有，保留历史支持，不进入 Desktop 默认闭包
│  ├─ runtime-dsh/                # 新增，官方 DSH 版本适配、生命周期/配置转换
│  ├─ desktop-contracts/          # 新增，Renderer 可用 DTO，不含 Host Secret 类型
│  ├─ dsh-nova-bundle/            # 新增，Nova Cordis 插件组合
│  ├─ dsh-nova-hub/               # 新增，Hub 客户端/缓存/能力编排
│  ├─ dsh-nova-role/              # 新增，RoleLock → DSH Agent Preset
│  ├─ dsh-nova-skills/            # 新增，DSH Skill Provider
│  ├─ dsh-nova-mcp/               # 新增，配置/凭据 → 原生 MCP Client
│  ├─ dsh-nova-policy/            # 新增，工具调用/安装/原生能力权限接线
│  ├─ dsh-nova-audit/             # 新增，脱敏本地队列和上报
│  ├─ dsh-nova-config/            # 新增，Binding 生命周期和配置校验
│  ├─ dsh-nova-ui/                # 新增，官方 UI 插件：Hub/Role/表单/开发者入口
│  ├─ extension-sdk/              # 新增，Nova 附加能力的版本化作者 SDK
│  └─ extension-testing/          # 新增，兼容性夹具、Mock SDK、契约测试
├─ templates/                    # 新增，MCP/Skill/DSH Plugin/Role 模板
├─ examples/                     # 新增，Wiki/Jira/Skill/配置型 Plugin 示例
├─ integrations/community/       # 新增，准入清单/包装元数据/补丁索引，不拷贝整仓
├─ releases/                     # 新增，Runtime/组件锁和兼容矩阵，制品不入 Git
├─ scripts/                      # 构建/验证/离线交付脚本
└─ docs/                         # 使用说明、作者文档、API 和迁移说明
```

这些目录是目标结构，当前仓库尚无 `apps/nova-desktop` 和 DSH Adapter。

已有 `contracts` 支持 configuration、secrets、runtimeBindings；`core` 有 RuntimeAdapter、角色继承和权限合并；`hub-api` 有角色草稿、联合校验、不可变发布版本；`secrets` 有 Windows DPAPI。直接扩展这些模块。

需要明确的现有缺口：

- `docs/capability-manifest.md` 仍要求 Plugin 包含 `.claude-plugin/plugin.json`。DSH Plugin 需要独立的包形态校验，不能按这个规则直接拒绝或当作兼容插件安装。
- `runtimeBindings` 当前能容纳新的 runtime 名称，但 DSH 绑定类型、SDK 和 RoleLock 编译器尚未实现。
- 当前 configuration 是字段列表，不等于已经具备可视化表单、版本化配置迁移和 Binding 状态机。
- 现有角色合并以能力 ID 和规则 ID 为主，不能直接宣称能正确处理多角色的版本交集、相同工具不同规则 ID 冲突，以及所有凭据场景。
- 当前 `RuntimeAdapter` 主要围绕文件生成和 CLI launch；DSH 需要生命周期、会话 Scope、内存凭据和 Cordis 服务接线，不能仅生成 JSON 文件就宣布适配完成。

## 3. 如何拿到想要的社区功能

### 3.1 三条接入路径

| 功能形态 | 实施方式 | 维护位置 |
|---|---|---|
| 已独立发布的标准 DSH Plugin/Bundle | 镜像精确版本，验证后直接由官方 Plugin Manager 加载 | 内网 npm + Hub 准入记录 |
| 需要 Nova UI、Role 或配置对接 | 保留原包，加 Nova Bridge；需要修代码时维护单组件 Fork | 主仓库 Bridge + 独立 GitLab 组件仓库 |
| 只存在于社区 Desktop Main/Preload 的功能 | 检查依赖与许可，按模块移植，保留来源提交及回归；不假设可 npm 安装 | `apps/nova-desktop` 或原生模块包 |

包装 Nova 元数据只改变目录和安装行为，不会自动把组件本身的配置、凭据和权限实现改成 Nova 的行为。有差异时需要 Bridge 或维护组件补丁。

### 3.2 第一批候选清单

以下包名来自社区公开 README，版本未作为 Nova 已验收版本；真正安装前锁定版本并验证目标 Runtime。

| 功能 | 候选包/来源 | Nova 接入决策 |
|---|---|---|
| 任务看板 | `@linxin666/dsh-client-ui-task-board` | 优先评估，绑定 RoleLock；与官方自动化避免重复调度 |
| Git Graph/Worktree | `@linxin666/dsh-client-ui-git-graph` | 优先评估，只允许当前 Workspace 已授权仓库 |
| 用量统计 | `@linxin666/dsh-usage` | 按企业模型网关适配；公共定价不直接当企业账单 |
| Skill 浏览 | `@linxin666/dsh-client-ui-skill-explorer` | 可借鉴或复用视图，数据源统一到 Nova/DSH Provider |
| 会话归档 | `@linxin666/dsh-session-archive` | 核对官方 Session 格式，保留运行中会话保护 |
| 主题 | `@linxin666/dsh-client-ui-skin-center` | 用户可选；不允许覆盖审批和认证提示 |
| SSH/SFTP | `@linxin666/dsh-ssh` | 企业可选能力；单独建连接配置和资源权限 |
| 远程访问 | `@linxin666/dsh-remote-web-ui` | 企业可选能力；明确配对、访问者身份和撤销 |
| 插件管理/公共市场 | 社区 Plugin Manager/Workshop | 安装入口统一为 Nova AI Hub，替换公网目录和安装链路 |
| 安装升级恢复 | 社区 Desktop 实现 | 模块审查后吸收，不视为一个可直接安装的 DSH Plugin |

可以保留用户想要的社区体验，不预先否定 SSH、主题、桌宠等功能；它们按优先级和企业准入作为可选组件。聚合 Bundle `dsh-web-all` 可在一次性评估环境试用，正式产品按需选包，以免重复注册 UI、市场或调度器。

### 3.3 社区组件记录与发布

`integrations/community/components.lock.json` 记录 component ID、源仓库/commit、原 npm 名称/版本/integrity、内部制品坐标、DSH 兼容范围、许可证/NOTICE、Patch 列表、网络访问、Nova Bridge 版本、验证结果及更新负责人。

未修改原包可镜像同名同版本并保持字节和 integrity 一致。修改源码后发布独立内部包名或明确的派生版本，不能把不同字节伪装成原作者同一个版本；同时检查 Cordis entry ID 和依赖图，避免原包/派生包同时注册。

一个组件的升级要依次更新原包锁、Bridge、配置迁移和兼容测试，再进入 Canary。每个组件指定维护人；没有维护人的 Fork 不进入默认 Bundle。

参考：[dsh-web 模块化安装与包清单](https://github.com/zhu1090093659/dsh-web/blob/dev/README.en.md)、[社区 Desktop 架构](https://github.com/ningbainb/deepseek-harness-desktop/blob/main/docs/desktop.md)。

## 4. 工作台功能与角色能力分开管理

必须区分“制品已安装”“组件已激活”“Agent 可以调用”，三个状态不能混为一谈。

| 层次 | 示例 | 激活边界 |
|---|---|---|
| Desktop Host/工作台 | 任务看板、Git UI、主题、Hub UI | Profile/应用级，切角色不卸载 |
| Workspace 集成 | 当前仓库 Git、项目 Wiki/Jira 连接 | Workspace，配置和数据有归属 |
| Agent 能力 | Skill、MCP Tool、角色指令、Agent Extension | Session/Agent Scope，由 RoleLock 控制 |

一个 Plugin 可以同时声明 Host UI 和 Agent 工具。UI 已显示不代表所有角色都获准调用该工具；工具枚举和执行两处都要按 Session 权限过滤。

Host Plugin 即使加载一次，也要在自己的 API 和数据查询中校验 Workspace/用户归属。隐藏侧栏图标不等于隔离数据。活动 Session 引用的包版本不能在另一个角色切换时卸载。

## 5. 开放开发入口

### 5.1 普通用户与能力作者

普通用户使用 AI Hub 搜索、安装、配置和加入角色。高级用户在“设置 → 开发者”进入：创建扩展项目、载入本地扩展、查看诊断、打开作者文档、导出制品。

首期面向内网能力作者开放；公开互联网的作者社区可复用同样的契约另行部署，不要求把内网目录、源码和凭据开放到公网。

拟新增 CLI 命令如下，当前不可直接执行：

```text
harness extension create --type skill|mcp|dsh-plugin|role
harness extension dev --path <directory>
harness extension validate --path <directory>
harness extension pack --path <directory>
harness extension publish --registry <internal-registry>
```

本地开发使用单独 `nova-dev` Home/Profile 和测试凭据。桌面提供“载入本地扩展”目录选择，不把生产 Profile 的 `node_modules` 链接到开发工作区。Skill/纯 UI 可支持安全的刷新；Host Plugin 或连接变更按生命周期重启/重连，不保证所有扩展热更新。

### 5.2 四类作者模板

| 模板 | 必需内容 | 加载方式 |
|---|---|---|
| Skill | `SKILL.md`、资源/脚本、Nova 目录元数据 | 官方 Skill Provider |
| npm MCP | `package.json`、声明的 bin、构建产物、配置/凭据定义 | 官方 MCP Client stdio；远程 MCP 可只交付连接描述 |
| DSH Plugin/Bundle | 官方认可的 npm/Bundle 元数据、Host/Client entry、兼容声明 | 官方 Plugin Manager/Cordis |
| Role | 声明式 RoleProfile、能力引用、策略和指令 | Nova Resolver → RoleLock → 官方 Preset |

Skill 资源可以直接读取，但脚本执行仍经过工具权限；Skill 不能自行安装未声明依赖、读取用户所有 Secret 或改写政策。

DSH Plugin 按官方格式加载。Nova Manifest 只是额外的目录、配置和权限描述，不创造另一套不兼容插件运行时。已有 Claude Plugin 要按内容迁移：其中通用 Skill 可能直接复用，Claude 专用 Hook/Tool/UI 需要显式适配。

### 5.3 SDK 的职责与限制

`extension-sdk` 只增加 Nova 能力：读取脱敏配置、发现当前 Workspace、申请授权动作、访问受限连接、打开固定 UI Slot、写脱敏审计和报告健康状态。实际 DSH 插件服务仍使用目标版本的官方 SDK。

Renderer SDK 不返回 Token/密码/文件系统句柄，不提供任意 shell IPC。宿主通过已安装组件身份而不是调用方自报 ID 绑定授权。Browser 页面在内存输入 Secret 是必要操作，但保存后不得通过读取 API 返回 Secret 明文。

任意 Node Host Plugin 与 Nova Host 同进程执行时，可以绕过 SDK 读取 Node API；因此 SDK 和 Manifest 不是隔离沙箱。第一期仅加载经审核的宿主插件。需要开放不受信任代码时，使用独立进程和真实 OS/网络/文件系统边界，或者改为远程 MCP；Electron BrowserWindow 的 sandbox 无法替代 Node MCP 子进程隔离。

Client Plugin 同源执行也可能访问页面状态；不受信任 UI 需要独立 origin/sandbox 容器及有限消息桥。不能仅靠隐藏按钮宣称它没有权限。

## 6. 统一配置模型与界面

### 6.1 四种对象

| 对象 | 保存内容 | 保存位置 |
|---|---|---|
| CapabilityVersion | 精确制品、配置 schema、凭据槽、权限声明、适配元数据 | Hub，版本不可变 |
| CapabilityBinding | 用户/Workspace 实例、普通配置、Credential 引用、状态和 revision | Desktop，本地为主 |
| RoleProfile/RoleLock | 能力要求与精确版本、Binding Slot、策略、指令 | Hub 模板 + Desktop Lock |
| Credential | 密码、Token、OAuth grant 等实际敏感值 | 本地 OS Store 或企业 Broker |

同一个 Jira MCP 可以只下载一次包，同时建立“个人研发账号”和“测试服务账号”两个 Binding；角色选择连接实例，不复制密码。单连接配置修改也不能悄悄影响其他 Workspace。

### 6.2 Schema 与配置语义

Manifest V2 需要新增版本化 `configurationContract`，明确支持的 JSON Schema 子集和有限 `uiSchema`。支持文本、数字、布尔、枚举、列表、URL、条件字段、只读组织字段和脱敏凭据槽；未知字段、错误类型和非法模板必须在 Host 再校验。

同时声明配置 scope、默认值来源、变更是否需要重连/重启、配置迁移、Credential 槽、认证方法、Secret 注入位置和健康探测。schema、UI schema 和 runtimeBindings 属于能力版本，不应只放在整个 Capability 的可变顶层。

组织锁定值不能被角色/个人配置覆盖。普通默认值按组织 → 角色 → Workspace → 用户实例 → 任务覆盖；任务覆盖只允许明确声明为 session scope 的字段。凭据是独立引用关系，不参与普通对象深度合并。

标准 UI 路径：

```text
AI Hub → 能力详情 → 安装
                     ├─ 无需配置：验证后显示“可用”
                     └─ 缺少必填值：打开配置抽屉 → 保存并测试 → 可用

AI Hub → 已安装 → 能力 → 配置/连接实例/权限/诊断
项目 → 集成 → Wiki/Jira/其他 Workspace 连接
角色 → 能力列表 → 选择已配置连接/新建连接
设置 → 连接与凭据 → 登录、替换 Token、撤销
```

首次安装后立即告知配置入口。不能把下载成功显示为已可用；有账号/密码要求且没有既有授权时，用户必须完成一次配置。后续角色可以自动复用被授权的连接。

### 6.3 Jira MCP 示例

以下为 Manifest V2 的概念示例，字段需先加入 `contracts` 并由适配器实现，不是当前已经可安装的文件：

```yaml
apiVersion: harness.nova/v2
kind: CapabilityManifest
metadata:
  id: jira-readonly
type: mcp
activation: agent
configurationContract:
  version: 1
  schema:
    type: object
    additionalProperties: false
    required: [baseUrl, projectKeys]
    properties:
      baseUrl: { type: string, format: uri }
      projectKeys:
        type: array
        minItems: 1
        items: { type: string }
  uiSchema:
    baseUrl: { label: Jira 服务地址 }
    projectKeys: { label: 可访问项目 }
credentials:
  - id: access-token
    required: true
    kind: token
runtimeBindings:
  deepseek-harness:
    type: nova-mcp
    compatibility: '=0.2.0-rc.2'
    transport: stdio
    entry:
      package: '@company/jira-mcp'
      version: '2.3.1'
      bin: jira-mcp
    envBindings:
      JIRA_BASE_URL: { fromConfig: baseUrl }
      JIRA_TOKEN: { fromCredential: access-token }
permissions:
  - action: jira.issue.read
    effect: allow
  - action: jira.issue.write
    effect: deny
```

实际包的环境变量、项目过滤参数和认证方法必须按该 MCP 的真实实现声明，不能假设所有 Jira MCP 都使用这些变量。配置地址还要与组织允许的域名策略交集，`format: uri` 本身不是网络访问控制。

stdio 由安装制品的确定入口和受控 Node 可执行文件启动，用参数数组，不拼 shell 字符串，也不在生产用 `npx latest`。仅注入必需环境和 Secret；HTTP MCP 的 Header 在 Host 内存组合，不把 Token 放 URL。

Basic Auth、Token、API Key、OAuth/Broker 都使用相同配置界面，但由不同认证适配器处理。OAuth 只有 MCP/服务支持对应流程时才提供，不能承诺任意内网服务均可 SSO。

### 6.4 账号、权限与包源的区别

要管理三种独立身份：Nova Hub 登录身份、GitLab/npm 制品读取身份、Jira/Wiki 业务访问身份。GitLab PAT 能下载 Plugin，不代表它能调用 Jira；Nova 登录成功，也不代表获得所有 MCP 权限。

默认由 Hub/同步服务访问 GitLab/npm 并产出可验证制品，Desktop 获取授权下载地址或使用只读制品凭据。业务账号留在用户本地或 Broker，避免每位用户都配置管理员级 GitLab PAT。

内网环境还要支持企业 CA、代理和 npm scope registry 映射；保持 TLS 校验，不能用 `strict-ssl=false` 解决证书问题。

### 6.5 变更、撤销与运行中任务

保存新配置先创建 candidate revision 并测试，成功后切换；失败保留旧可用连接。缺少有效授权时保持 needs-input/auth-required，不能继续透传旧的已撤销凭据。

状态至少覆盖 downloaded、needs-input、testing、ready、degraded、auth-required、disabled、failed。UI 用中文解释，并提供配置/重试/日志入口。

运行中 Session 固定 RoleLock；新增能力生成新 Lock，供新任务使用。凭据轮换可以保留 Binding ID，但更新 revision 并受控重连；撤销权限/账号必须即时阻止后续调用，不能被旧 RoleLock 缓存绕过。已经发出的远端调用是否可取消，要按对应服务能力处理并记录结果。

## 7. 角色组合与权限执行

普通用户使用组织角色；高级用户复制角色、添加能力、选择连接实例并保存个人角色。支持一个角色引用多个能力或继承多个模板，不等于自动启动多个 Agent。多 Agent 协作作为独立任务能力后续实现。

角色编译流程：

```text
组织角色版本 + 用户角色覆盖 + Workspace 连接
→ 检测继承环/依赖冲突/版本交集
→ 检查 DSH 精确版本及插件 SDK 兼容性
→ 解析 Credential 状态和 Binding Scope
→ 编译有效权限和工具集合
→ 生成不可变 RoleLock
→ 官方 Agent Preset + Skill/MCP/Tool 注册
→ 新建 Session
```

组合规则：

- 同一能力不同版本约束取交集；无可用交集时明确报错，不能静默选择最后一个版本。
- 多个角色要求同一 MCP 的不同账号时使用具名 Binding Slot；同名工具需要确定命名空间，不能覆盖。
- 组织禁止项始终生效；角色可授予的权限不能超过组织授权上限。
- 对同一 action/resource 和匹配条件评估所有规则，以 deny 优先，其次 requireApproval。规则 ID 仅用于追踪，不能作为唯一冲突判断键。
- 空缺必需能力或必需 Credential 时禁止运行该任务并引导补齐；可选能力缺失时允许继续并解释缺失项。
- RoleLock 保存能力精确版本、配置 revision/引用、Binding ID 和策略版本；不保存实际 Secret。
- 系统提示词告诉 Agent 有哪些规则，但真正执行由 Host/工具权限与服务端授权完成。

Jira Readonly 不能只在 UI 中隐藏写工具：优先选只读包/只读 Token/服务端 ACL，再在工具枚举和每次调用前校验。MCP 不支持资源级授权时不能宣称仅凭 schema 的 projectKeys 已实现安全隔离，需要服务端 ACL 或受控 Gateway。

后台任务同样保存 RoleLock、Workspace、凭据引用和执行策略；触发前重新检查组织撤销。默认需要人工审批的写操作不能在无人值守环境静默批准，任务应等待审批或显示受阻。

## 8. GitLab、npm 与安装所有权

建议独立能力仓库：

```text
GitLab nova-platform/nova-harness            # 产品主仓库
GitLab nova-platform/dsh-upstream            # 官方镜像
GitLab nova-community/<component>            # 修改过的单组件 Fork
GitLab nova-skills/<skill>                   # Skill 源码与精确 commit
GitLab nova-plugins/<plugin>                 # DSH Plugin/Bundle 源码
GitLab nova-mcp/<mcp>                        # MCP 源码，CI 发布私有 npm
GitLab nova-roles/<role-catalog>             # 可选，版本化角色模板
```

Skill 下载匹配 GitLab project ID + commit + entry path + 制品摘要；npm MCP 匹配 registry/source identity + package name + exact version + SRI；构建后的 Plugin 推荐从私有 npm 安装，也可从 GitLab Release 提供带锁依赖的发布包。源码 archive 里残留 `workspace:*` 不代表可直接运行。

默认内网通过镜像获取社区原包及其全部依赖，不要求用户运行时连接 GitHub、公网 npm 或社区市场。Role 只引用 Hub capability ID/version，由 Plan 锁定具体来源，不用搜索名称当下载坐标。

安装所有权必须单一：

- Nova Artifact Store 负责下载、摘要、来源和缓存。
- 官方 Plugin Manager 是 DSH Profile 包依赖和安装事务的唯一写入入口；Nova 安装编排负责前后校验和恢复，不再自行对同一 `node_modules` 执行独立 npm install。
- 无法从本地已验证 tarball或内网 registry 安装时，先补齐载体接口，不能绕过闭包验证。
- Skill 由 Provider 读取；MCP stdio 包进入独立受控制品闭包；远程 MCP 不需要下载本地服务端 npm 包。
- 删除角色中的能力只改变新 Session 可见性；真正卸载先检查其他角色、连接和运行任务引用。

## 9. 外网开发、内网导入与交付

外网原型用 Mock Hub、合成 Wiki/Jira 服务和测试包验证全部路径。真实域名、企业 CA、组织策略、GitLab/npm 地址和账号以部署配置或内网 Provider 注入，不写进公共模板。

内网已有修改先形成 Delta Inventory：外网导入基线、内网提交、契约/数据库版本、修改模块、组织 Provider 和环境配置。实际源码没有核对前不能保证无冲突；导入采用独立 integrate 分支与逐提交迁移，保留内网提交。

离线交付包包含 Nova Git Bundle/patch、需要的新官方 tag或补丁、Runtime 和社区组件锁、npm 完整依赖闭包、构建工具链/平台原生制品、配置/数据库迁移、测试夹具、许可证与摘要。运行依赖齐全不等于内网能构建；还要验证开发工具链和目标平台所需构建输入。

一次发布冻结 Desktop + 官方 Runtime + Nova Bundle + 社区组件兼容组合。Hub 能力可以独立更新，但必须匹配 Desktop/DSH/SDK 的已验收范围；组织角色发布不会静默改变旧 Session。

## 10. 实施顺序与完成标准

| 顺序 | 开发内容 | 可演示结果 |
|---|---|---|
| 1 | 固定官方候选版本；验证发布包/源码桌面接线；建立 Mock 和锁 | Nova 品牌应用启动，Home 隔离，可聊天 |
| 2 | 契约 V2、DSH Adapter、原生 Skill/MCP 最小接线 | 测试 Skill 与测试 MCP 在官方 Agent 中可用 |
| 3 | AI Hub 搜索、精准安装、Binding 和 schema 表单 | Wiki/Jira 下载后可填配置、保存并测试 |
| 4 | RoleLock 编译、角色编辑与调用权限 | 前端角色自动加载 Skill 和只读 Wiki/Jira |
| 5 | 一个社区组件 Bridge | Git Graph 或任务看板接入 Nova，真实数据可用 |
| 6 | 作者 SDK、四类模板、本地开发入口 | 作者无需修改 Nova 核心即可开发并本地加载 |
| 7 | 内网镜像、升级回滚、诊断、安全模式和发布闭包 | 清洁 Windows 机器离线安装、升级、恢复 |

第一条验收路径固定为：搜索 Wiki MCP → 精确安装 → 填服务地址和凭据 → 测试成功 → 加入前端角色 → 新建项目任务 → Agent 调用 Wiki 并修改本地代码 → 写操作按权限审批。

社区组件先接入一个后复制方法；不要同时把全部插件、Role 编辑、OAuth、原生多平台打包和多 Agent 协作铺开。

必要验收覆盖错误包来源、版本冲突、缺失配置、错误凭据、撤销、跨 Workspace 访问、写工具拒绝、Host Plugin 失败恢复、配置迁移、运行中 Session 不被替换，以及内网无公网的首次启动。每个具体组件只有真实通过后才显示兼容，文档清单不等于运行验收。

## 11. 相关文档

- [总体实施方案](nova-desktop-deepseek-harness-implementation-plan.md)：RoleLock、配置状态机、精准制品和权限的详细设计。
- [当前能力契约说明](capability-manifest.md)：现有 V1 格式，仍需迁移 DSH Plugin 规则。
- [当前角色说明](role-authoring.md)：现有 V1 角色能力，不等于本蓝图的 V2 编辑器已实现。
- [社区模块化 Plugin 清单](https://github.com/zhu1090093659/dsh-web/blob/dev/README.en.md)。
- [官方 Desktop 开发与打包说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md)。
