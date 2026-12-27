# Harness Hub 与 CLI 能力管理

本次修改仅针对 `nova-harness` 仓库。前端品牌为 **Harness Hub**，CLI 可执行名称为 **harness**。包名、`NOVA_*` 环境变量、`.nova` / `.nova-harness` 目录及 `harness.nova/v1` 保持兼容，既有内网配置无需批量改名。

## 命令入口

已安装 CLI 包更新后，可执行 `harness --help`。开发环境无需重复安装依赖，可通过 `node apps/cli/dist/main.js --help` 使用同一个命令入口。

```bash
harness init --role frontend --runtime deepseek-harness
harness search jira
harness info jira
harness add jira
harness add jira@1.2.0 --dry-run
harness add npm:@corp/jira-mcp --source corp-npm --version 1.2.0
harness add git:ai/skills/frontend --source corp-gitlab
harness add https://gitlab.intra/ai/skills/bundle --skill skills/frontend
harness configure jira
harness configure jira --file jira.params.json
harness secret set JIRA/TOKEN
harness update jira --check
harness update jira --version 1.3.0 --dry-run
harness update --all
harness disable jira
harness enable jira
harness remove jira
harness delete jira
harness history
harness rollback <revision-id>
harness cache verify
harness prune
```

`--scope user|project|local`、`--project <路径>` 选择操作范围。`update` 不传能力 ID 时等价于 `update --all`；`--all` 不与 ID 混用。`remove` 与 `delete` 完全等价，**不会删除 GitLab 仓库、远端 npm 包或 Secret**。远端发布与撤回不是本地卸载操作。

## 参数与凭据在哪里配置

安装后返回 `harness configure <能力 ID>` 入口。无 `--file` 时显示当前非敏感参数、字段定义、必填要求和凭据引用；有 `--file` 时合并参数并生成事务。数字、布尔与对象原样保留在资源清单中，不全部转换为字符串。

例如参数文件 `jira.params.json`：

```json
{ "JIRA_URL": "https://jira.intra", "TIMEOUT": 30000 }
```

具体键名必须以该能力清单为准，不能套用其他 MCP 的参数。支持基础 JSON Schema：`type`、`enum`、数值范围、字符串长度、`pattern`、`format: uri`；未知约束明确报错，不假装已校验。复杂嵌套 Schema 的完整支持仍需扩展验证器。

密码、Token 使用 `harness secret set <清单中的引用键>`，不放进参数 JSON。旧版本如把敏感字段放入普通参数，本次 Apply 会要求迁移到 Secret Store。Secret 的值不进入计划、资源清单、Lock 或 Revision。

CLI 不提供图形化配置窗口。下一步桌面端应从资源清单的 `requirements.configuration/secrets` 生成表单，调用同一套管理服务；不能把 Hub Web 详情页的“复制安装命令”说成已经实现的桌面一键安装。

## 生命周期保证

- `add` / `update` 保留配置和禁用状态，更新覆盖层中的精确版本并解析必要依赖与冲突。
- `--dry-run` 只计算计划，不写 Desired、Plan 和本地能力索引。普通执行也先暂存候选 Plan，Apply 创建旧状态快照后才提交 Desired。
- Apply 在跨进程锁内校验本地状态、执行安装、保存 Ownership/Lock；失败逆序恢复操作及旧状态。候选 Plan 带选定版本的目录摘要，来源、版本元数据或配置声明变化后必须重新生成计划。
- 删除角色必选项或仍被依赖的资源会报冲突。禁用不会删除文件或凭据；先禁用依赖方，再禁用其依赖。启用时也需先启用必要依赖。
- 删除保留非敏感配置，重新添加时恢复。依赖不会被随意批量卸载；`prune` 仅回收未被任何作用域和历史 Revision 引用的 Store 版本，并与 Apply 共用进程锁。
- 不可变 Store 新增来源摘要，复用时验证内容摘要和入口；同版本制品变化明确拒绝。旧 Store 没有来源摘要时仍验证内容和包坐标，不反向捏造其历史来源证明。

## GitLab 与私有 npm 如何准确匹配

`/api/v1/catalog/lookup` 使用完整来源坐标匹配，不依赖模糊搜索的第一页。重复坐标返回候选信息，要求指定来源、Skill 或能力 ID。同步时同一能力 ID 不允许被另一来源/入口静默覆盖；同名资源在清单中声明不同的 `metadata.id`。

GitLab 根目录存在 `SKILL.md` 时保留原有能力 ID。根目录没有入口时，在已固定的 commit SHA 上递归发现各子目录 `SKILL.md`，每项单独记录入口和清单路径。默认 ID 类似 `bundle--skills-frontend`，可在对应目录的清单 `metadata.id` 中显式指定。每个版本的入口、manifest、归档来自同一提交；标签里不存在入口的版本不会作为可安装版本暴露。安装保留归档内容，Provider 使用对应 Skill 子目录，辅助脚本和 references 不只下载一个 Markdown 文件。

npm 使用 Hub 记录的固定包版本和 tarball，验证已声明的 integrity，以及 `package.json` 包名/版本。不会全局安装，也不会启动 `npx ...@latest`。一个包有多个 bin 时必须声明 `runtimeBindings.deepseek-harness.configuration.bin`，不能默认选第一个。

包包含锁文件时使用 `npm ci`；否则安装生成锁文件并随不可变 Store 保存。**没有来源锁文件的首次依赖解析仍会受私有源当时可用版本影响**；要求跨机器严格复现时，发布包应包含 `npm-shrinkwrap.json`。安装脚本默认禁用，只能由部署配置显式开启。

GitLab/npm 凭据通过部署配置的 `authRef` 从 Secret Store 读取；只向对应来源发送。当前 CLI 直接下载私有来源，客户端仍须拥有读取权限，尚未实现 Hub 制品代理，不会把服务器管理员 Token 发给所有客户端。

## DeepSeek 接入边界

新部署与新项目默认 Runtime 为 `deepseek-harness`，输出 Harness 自有声明文件：

`<Harness 根目录>/runtimes/deepseek-harness/<状态分区>/capabilities.json`

实际根目录沿用 `NOVA_HARNESS_HOME` 或用户 `.nova-harness`。清单包含身份分区、角色、权限、活动能力、Store 路径、MCP 启动命令、非敏感参数、Secret 引用、配置要求与版本绑定。其 `kind` 为 `HarnessResourceManifest`，`activation` 为 `provider-required`：这是双方的资源交接协议，**不是 DeepSeek 官方配置文件**。

本次没有修改或启动 `super-harness` 的 Provider，下载成功不代表桌面 Agent 已加载。下一步在那里接入一键安装、界面配置、MCP 启停、Skill Provider 和原生 Plugin/Bundle 管理，并根据官方加载机制处理重启需求。

原生插件需有 `package.json` 的 `dsh` 声明和 `deepseek-harness` 绑定；GitLab 自动识别此入口。旧 `.claude-plugin/plugin.json` 保留为历史兼容能力，不能假装直接加载到 DeepSeek。显式 `--runtime claude-code` 仍可使用旧适配器，不会主动迁移或清空历史 Claude 配置。

## 内网带入

带入本仓库的代码差异，保留内网 Deployment Profile、包 scope、GitLab Group、API 地址和密钥引用。不要用外网 mock 配置覆盖内网配置。本次 CLI 改名后需更新已分发的 CLI 包，使系统 PATH 上出现 `harness`；不会自动卸载用户原有 `nova` 全局包。

按现有发布流程构建受影响的 contracts/core/installer/source/CLI/API/Web 包，部署后同步来源。现有数据库角色不会在服务启动时被 seed 覆盖；新角色模板默认使用 DeepSeek，已有角色可由管理员显式更新。
