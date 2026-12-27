# 内网资源、角色组合与安装链路审查

审查日期：2026-10-07。范围：当前工作区源码、内网部署模板、角色定义和本地测试；未连接实际内网 GitLab、cnpm、Hub 或数据库。下述代码缺陷可以由本地证据确认，但没有实际报错与配置，不能认定其中某一项就是现场故障的唯一原因。

## 判断

GitLab 管 Skill/Plugin、cnpm 管 npm MCP、Hub 汇总目录与角色、终端执行安装的分层方向可行。当前实现有真实功能断点，也有尚未兑现的契约字段。原有 37 个测试通过，仍未覆盖私有 npm 依赖安装、多角色项目应用、Tag 版本摘要与角色草稿发布。

Hub 同步成功不代表终端安装成功：Hub 提供元数据，终端直接下载 GitLab/npm 制品并安装 npm 生产依赖。Hub 与每个终端各自需要网络访问和只读凭证；Hub 的环境变量不会自动成为终端凭证。

## 本轮已修复

| 断点            | 原行为与后果                                                              | 当前修改                                                                          |
| --------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 项目组合角色    | `project apply` 只读取 `extends[0]`，忽略其余角色与项目能力覆盖           | 全部角色进入 Hub 组合解析；传递增删、禁用、版本范围与配置                         |
| 用户固定版本    | 切换角色时把覆盖项压缩成 ID，丢失 range                                   | Hub 兼容旧字符串请求，也接受完整能力要求对象                                      |
| 能力配置        | Resolver 输出始终为 `{}`                                                  | 保留角色与覆盖层配置                                                              |
| GitLab manifest | 同步硬编码空依赖、冲突、绑定、Secret 和配置                               | 解析并校验声明；依赖/冲突/绑定按版本映射                                          |
| GitLab Tag 摘要 | 旧 Tag 归档使用默认分支 manifest 摘要，默认分支变化可导致完整性校验失败   | 按固定 Commit 读取 manifest 和入口；默认分支读取同样先固定 Commit                 |
| GitLab 路径     | 下载硬编码 `/api/v4` 和项目 web URL 的 origin；校验硬编码 manifest 文件名 | 使用来源 baseUrl/apiPath/manifestPath，支持 GitLab URL 前缀与自定义 manifest 路径 |
| npm manifest    | 安装专用精简 Packument 可能不含自定义字段；代码丢弃依赖等声明             | 请求完整 JSON；按包版本保留能力依赖、冲突与绑定                                   |
| cnpm/Nexus 配置 | 显式选择这两个 adapter 即使有 seedPackages 也报错                         | 有 seeds/index 时按清单发现，Nexus 支持按仓库分页发现并过滤 npm 包，cnpm 需提供索引或使用兼容检索     |
| 私有 npm 依赖   | 主包下载带 Token，但 `npm install` 没有得到 Token                         | npm 子进程使用引用环境变量的临时 userconfig；结束后清理                           |
| Windows npm     | 无 shell 直接启动 npm.cmd                                                 | 使用 Node 启动 npm-cli.js；无生产依赖时跳过 npm install                           |
| 首次禁用        | 新安装能力总是 enabled=true                                               | 安装后的启用状态取 Desired                                                        |
| 角色草稿        | 编辑读取优先返回已发布版本                                                | 编辑读最新版本，安装只读已发布版本                                                |
| 角色发布        | 同版本可覆盖已发布内容；发布不校验；新发布会取消旧版 published 标志       | 已发布内容修改必须升版本；发布先验证；保留历史 published 状态                     |
| 重启 Seed       | Compose 每次启动执行 seed，覆盖内置角色的数据库文档与映射                 | 只补充缺失角色，不重置已有角色或删除状态                                          |
| Master Password | 示例变量与 CLI 读取变量不一致                                             | 支持 NOVA_HARNESS_MASTER_PASSWORD，并兼容 NOVA_MASTER_PASSWORD                    |
| 下载凭证        | 重定向时可能把来源 Token 发给其他允许主机                                 | 仅来源同源初始请求带凭证；跨 origin 跳转去掉认证头                                |

本轮未修改数据库结构。已在旧代码下被 Seed 重置的角色映射需要重新恢复；修复不能恢复已丢失内容。

## 仍需优化的确定问题

### P0：能力依赖解析还没有统一覆盖自由安装

`apps/cli/src/commands/capabilities.ts` 中 add/remove/update 直接修改 Desired，没有经过与角色相同的依赖和冲突解析。角色安装能读取本轮恢复的 manifest 依赖，但直接 `harness add` 可能漏装能力依赖，删除也可能留下依赖断裂。应让全部能力变更经过统一 resolver，并在实际写 Desired 前完成验证。

`packages/core/src/profile-merge.ts` 对同 ID 的父角色能力采取后者覆盖：父角色分别声明 `^1` 与 `^2`，组合时可能只剩其中一个约束。`resolver.ts` 独立选择推荐版本，再比较是否一致，未尝试选择满足所有约束的共同版本。例如 `*` 与 `^1` 同时要求 shared，而 shared 有推荐版 2.0.0 和旧版 1.5.0，当前可能报告冲突，尽管 1.5.0 有解。下一步应保留所有来源约束，并实现范围求交与必要的依赖回溯。

### P0：目录版本治理有两份数据

`AdminService.recommendVersion/disableVersion/updateCompatibility` 修改 CapabilityVersion 记录，而安装解析主要使用 Capability.effectiveData 内嵌 versions。两者未统一更新，因此管理端推荐、停用、兼容设置可能没有影响实际解析。需要单一版本读取来源，并保护管理员覆盖不被下次同步抹掉。

`SyncService` 通过连接池上的独立查询取得和释放 PostgreSQL session advisory lock，不能保证使用同一数据库连接。应使用固定连接或事务级锁覆盖受保护工作；否则可能重复同步或残留锁。

### P1：角色模板需要业务映射

`manifests/roles/*.yaml` 全部能力列表为空，`mappingStatus: pending`。frontend/backend/fullstack 等名称只是角色模板，不会自动识别“该装哪些企业 Skill/MCP”。管理员需要使用 Catalog 的真实 capability ID 完成映射，校验后发布；修改已发布模板时应把 metadata.version 升到新版本。

目前角色主要是能力集合与权限集合。defaultAgent/defaults 没有完整传递到 CLI Runtime 编译与启动；如果期望角色同时具备人格提示、职责、默认 Agent、工具权限，应明确这些语义，并把它们写入实际可被 Runtime 读取的产物。

### P1：安装到 Store 不代表 Runtime 可执行

当前 CLI 实际只使用 Claude Code Adapter；npm MCP 默认从 package.json.bin 选首个入口并由 Node 启动。manifest.runtimeBindings 被保留用于兼容信息，但自定义 command/args、远程 HTTP MCP、多个 bin 的入口选择尚未完整消费。

GitLab 发现只覆盖 Skill/Plugin，npm 发现固定为 MCP。契约中的 agent/hook/policy/pack 不能据此视为已有完整发现与执行链路。需逐类型定义发现、入口、安装、编译、启动与 Doctor 规则，并对未支持类型返回明确错误。

### P1：制品和网络策略仍不完整

- npm 不带 manifest 仍进入目录，不再标记 needs-review 或要求审核；DeepSeek 桌面加载仍需提供正确 Runtime 绑定、执行入口与参数声明。免审批不代表缺失技术配置也能运行。
- 能力 ID 需要企业范围唯一。npm 自动 ID 去掉 scope 和 `-mcp`，GitLab 自动 ID 仅使用项目 path，不同 Group/Scope 可撞名并覆盖来源。生产资产应显式声明唯一 ID，并在同步时拒绝来源冲突。
- 配置中 caFile/proxyUrl/rejectUnauthorized 没有完整接入所有 fetch；HTTP 内网可以先运行，HTTPS 企业 CA 应通过实际 Node 信任链配置并验证。
- npm 子进程不受当前下载白名单的完整约束；依赖与锁文件中外网 URL、原生构建、生命周期脚本可能导致离线安装失败。应在入库前验证整个生产依赖闭包来自内网。
- allowedMaintainerTeams 当前只有契约字段，没有完整强制执行；不能以其作为已落实的安装授权控制。
- Plan.catalogChecksum 未在 Apply 中对完整 Catalog 元数据重新核验。版本号相同但来源元数据或归档变化时，需要不可变版本约束和真正的快照校验。
- npm/GitLab secrets/configuration 目前是能力级声明，而不同版本可能要求不同配置；版本切换时需避免用推荐版配置解释旧版。
- 原 npm 子进程忽略标准错误，外层 Apply 又把故障收敛为 APPLY_FAILED。应输出脱敏的步骤、源 ID、域名、HTTP 状态与 cause，帮助定位现场失败。

### P2：管理端与诊断体验

当前角色页能选择能力，版本、继承、权限通过 JSON 编辑；没有完整的自定义角色创建向导。目录选项只读取前 100 个能力，超过该数量的企业资产需分页或远程搜索。完整 JSON 与可视化能力选择状态未双向同步，交替编辑可能覆盖新配置。建议拆分角色基础信息、继承图、能力选择、冲突说明和发布预览。

健康检查声明的发现映射、配置必填项检查，以及 Runtime 实际启动/握手检查需要继续完善。安装完成后的验收必须包含可被 Claude Code 加载的 Skill/Plugin 和 MCP 握手，不能只检查 Store 存在。

## 内网配置与操作示例

以下 ID、包名与主机均为示例，必须替换为内网实际值。私有源无法枚举包时，推荐显式索引：

```yaml
sources:
  - id: corp-npm
    displayName: 内网 cnpm
    type: npm
    registry: http://cnpm.intra
    authRef: CORP/NPM_TOKEN
    adapter: static-index
    scopes: ['@corp']
    packagePatterns: ['@corp/*-mcp']
    seedPackages: ['@corp/gitlab-mcp', '@corp/docs-mcp']
```

GitLab 需要实际存在 `rootGroup/skills` 与 `rootGroup/plugins`，每个项目有有效默认分支与根入口；当前不是一个仓库中任意多个 Skill 的扫描器。发布的 Tag 要包含入口及本版本 manifest。下载最终域名需要在 Deployment 白名单中，终端与 Hub 使用一致的 source ID 和实际地址。

建立自定义组合角色：

```yaml
apiVersion: harness.nova/v1
kind: RoleProfile
metadata:
  id: corp-fullstack
  displayName: 企业全栈工程师
  version: 1.0.0
extends: [frontend, backend]
runtime:
  default: claude-code
capabilities:
  required:
    - id: corp-review-skill
      range: ^1.0.0
    - id: corp-gitlab-mcp
      range: ^1.0.0
      configuration:
        GITLAB_URL: http://gitlab.intra
  recommended: []
  optional: []
  denied: []
permissions: []
defaults: {}
```

角色 referenced ID 必须与 Catalog 中的 capability.id 一致，不能填仓库地址或 npm 包名代替 ID。父角色需要已发布。Secret 使用单独 secret set，不写入 configuration。

```powershell
nova --config D:\Nova\internal.offline.yaml hub sync
nova --config D:\Nova\internal.offline.yaml search
nova --config D:\Nova\internal.offline.yaml role create corp-fullstack
nova --config D:\Nova\internal.offline.yaml role edit corp-fullstack --file .\corp-fullstack.yaml
nova --config D:\Nova\internal.offline.yaml role validate corp-fullstack
nova --config D:\Nova\internal.offline.yaml role publish corp-fullstack
nova --config D:\Nova\internal.offline.yaml secret set CORP/GITLAB_TOKEN
nova --config D:\Nova\internal.offline.yaml secret set CORP/NPM_TOKEN
nova --config D:\Nova\internal.offline.yaml init --role corp-fullstack --yes
nova --config D:\Nova\internal.offline.yaml doctor --deep
```

Hub 容器需另行设置 NOVA_SECRET_CORP_GITLAB_TOKEN/NOVA_SECRET_CORP_NPM_TOKEN。CLI 用户保存的凭证不提供给 Hub。

项目组合角色可在 `.nova/profile.yaml` 的 extends 中声明多个 `roles/<id>`，capabilities.add 指定完整范围与配置，再执行 `nova --config <部署配置> project apply --yes`。本轮新增 roles 请求和完整 add 对象，Hub 与 CLI 必须一起升级。

## 升级与现场验收

本地验证：49 个测试全部通过（原 37 个，新增 12 个），全量 build、typecheck、lint 通过；最终安装器变更也重新构建并复测。新增用例覆盖项目组合、Hub 组合解析、角色草稿/发布保护、来源声明与 Tag 摘要、Windows 上真实 npm 私有依赖安装、Seed 保留已有角色。Hub/角色数据库测试使用替身，尚未完成真实 PostgreSQL、内网镜像或 Claude Code MCP 握手验收。

本轮修改落在源码与本地 dist。仓库中的 artifacts/*.tgz、旧 Docker 镜像压缩包和内网已部署服务不会自动更新；不能把源码测试通过当作内网升级完成。

外网准备区重新构建 Hub 镜像与 CLI/依赖包，使用新的发布版本和镜像 Tag，校验后导入内网。Hub 与 CLI 同批升级，随后执行 sync，重读能力元数据并重新生成 Plan。不要仅更新 CLI，因为旧 Hub 会丢弃新增组合请求字段。

验收次序：配置校验 → Hub/source 最小连通 → GitLab Skill 与 Plugin、cnpm MCP 各同步一个真实样本 → 映射并发布非空自定义角色 → 终端制品下载与私有 npm 依赖安装 → Runtime 配置加载/MCP 握手 → 组合角色应用 → 禁用/卸载/失败回滚 → 重启后角色映射仍保留。

现场定位还需要：失败命令与完整脱敏报错、实际 Deployment sources/downloads 配置、Hub sync 结果、角色文档、CLI/Hub 版本、终端操作系统和 Node/npm 版本。不要发送 Token 或 Vault 文件。
