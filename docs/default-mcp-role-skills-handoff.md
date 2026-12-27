# 默认 MCP 与角色技能包：内网落地说明

这次交付是源码补丁和 Skill 文件，不是新 EXE。Desktop 改动在 `super-harness`，角色材料和导入工具在 `nova-harness`。不要把两个仓库的文件混着覆盖，也不要用外网整库覆盖内网已有修改。

## 一、先改这两个地方的资源 ID

桌面配置模板是 `super-harness/nova/default-mcp.example.json`。复制到内网部署目录，例如 `E:/harness/deployment/default-mcp.json`。里面预放 yapi、memory、nova-ui-plus、markitdown、jira、dbhub、playwright、gitlab、wiki、codegraph 共十个 ID。

`gitlab`、`wiki`、`codegraph` 是按你要求填写的占位值。其他七个也要对照内网 Hub 详情的资源 ID 检查一遍。这里填的是 Hub ID，不是 npm 包名；例如 `@nova-cbb/jira-mcp` 对应的 Hub ID 可以是 `jira`。包名、版本、下载地址、准确 bin、env 映射由 Hub 资源声明和部署可信源负责，桌面不猜命令。

角色映射模板是 `nova-harness/manifests/role-skills/mcp-id-mapping.example.json`，复制成内网自己的 `mcp-id-mapping.json`。左侧保持模板名称，右侧改成真实 Hub ID。导入角色时传这个映射文件，避免手工修改九个角色。桌面默认清单与角色映射指向同一批资源。

默认清单的 `revision` 可改成 `company-tools-20261015`。需要锁版本时写 `{ "id": "jira", "version": "1.2.3" }`，不要写 `latest`、`^1.2.3`；不写版本则首次按 Hub 推荐版本安装并在本地固定。修改清单后重启桌面。

## 二、启用默认安装与统一配置

在你已有的桌面启动环境中增加：

```powershell
$env:NOVA_DEFAULT_MCP_FILE = 'E:/harness/deployment/default-mcp.json'
```

原有 `NOVA_HUB_API_URL`、`NOVA_DEPLOYMENT_CONFIG`、`HARNESS_DESKTOP_RESOURCE_HOME` 仍然需要，具体看 Desktop 的 `nova/deployment-env.example.ps1`。Hub URL 必须与部署 YAML 一致，GitLab/npm 地址和下载主机必须在可信来源中。不要把账号密码写到默认清单或提交到 Git。

完全退出桌面（含托盘），从上述环境启动。默认 MCP 在用户范围准备：不需要参数的直接尝试加载，需要参数的保留安装结果、标明待配置。准备结束后，有待处理项会弹出统一窗口。之后随时打开 **AI Hub → 统一配置 MCP**，按 MCP 分组填写地址、账号、Token 等，再一次保存。

表单动态读取每个 Hub 资源的 `configuration`、`secrets` 和支持的 Schema，不是写死 Jira。说明、必填、类型、公开默认值也来自声明。资源作者必须明确声明参数；程序不会从任意 npm 包中自动推断所有 env。支持字符串、数字、整数、布尔、枚举、URI 和字符串数组；复杂嵌套配置通过已支持的 JSON/TOML 文本参数及文件绑定接入，不静默忽略未知约束。

同名 `TOKEN` 仍按 MCP 隔离。空秘密输入保留旧值；已提交秘密草稿清空，Host 不回传秘密。旧值的单独删除在对应资源详情中完成。保存成功不等于服务连接成功，以实际激活结果为准。若有 Agent 正在运行，先等回合结束再改运行配置。

## 三、自由插拔、增加和移除

**已安装**支持更新、启用、停用、移除。停用保留配置但释放实例；明确移除的资源在重启后不会被默认清单偷偷装回，想恢复时从目录手动安装。修改默认清单不会自动升级已有版本，也不会自动卸载不再列出的资源。

单个默认资源失败不影响其他独立成功项。相同清单的失败项不会在每次启动反复安装，可以点击**重试安装**；新清单会重新处理缺失项。清单错误、私有源认证失败、缺少 npm/Python 运行依赖等都需要修正来源或部署，不是给它多点几次就能好。

未来 MCP 发布到现有私有源／GitLab，配好 Hub 声明并同步，用户就可以目录搜索安装。需要全员默认安装时再加入部署清单。安装过程不取消官方工具权限，不执行任意 npm lifecycle 脚本，不共享个人业务凭据。Role 只控制能力组合，不替代 Jira、Wiki、数据库自身 ACL。

## 四、这次实际技能包

发送目录是 `D:/nova-package/role-skill-delivery-20261015/delivery`。使用标准 ZIP，Bandizip 可以解压；单包最大约 7.2 MB，全部远低于 2 GB。

| 文件                          | 用途／技能数量                            |
| ----------------------------- | ----------------------------------------- |
| `00-shared-skill-library.zip` | 全部 136 个去重 Skill，完整目录及引用文件 |
| `product.zip`                 | 产品经理，15                              |
| `frontend.zip`                | 前端工程师，27                            |
| `fullstack.zip`               | 大前端／前端 + Node.js，28                |
| `backend.zip`                 | 后端 Java／Python，26                     |
| `qa.zip`                      | 测试，16                                  |
| `designer.zip`                | UI/UE，16                                 |
| `delivery-manager.zip`        | 项目交付统筹，14                          |
| `architect.zip`               | 架构师，16                                |
| `operations.zip`              | 运维，18                                  |
| `roles/`                      | 九个可导入的 RoleProfile YAML             |
| `SHA256.json`                 | ZIP 大小、SHA-256 与未分发项目说明        |

共享库已经包含各角色全部技能。通常只需要共享库 ZIP、`roles/`、说明和校验文件；单角色 ZIP 是方便分发的替代材料，不必全部重复上传。

前端和大前端已加入 Nuxt、Nuxt 4、AI SDK、提示词工程和 LLM 评估；大前端另含 Nitro、RAG 和 MCP 构建。`SKILLS.json` 逐条说明用途与默认／按栈／按需。当前 antfu Nuxt 对应 Nuxt 5 预览、Nitro 对应 Nitro 3；Nuxt 4 项目优先选 `nuxt4-patterns`，不要把不同主版本同时无差别启用。已有 Nuxt 3 项目仍以项目锁定版本和公司文档为准，不自动升级框架。

每个 Skill 保留原始 `UPSTREAM_SKILL.md`、来源提交和说明 `UPSTREAM.json`、许可证材料 `_licenses/`。生成的 `SKILL.md` 加入内网使用约束，并为 Hub 加上 `nova.manifest.yaml`。AI SDK 文档有本地副本，UI/UX 的 scripts/data 已展开为普通文件。未执行第三方脚本。`doc-coauthoring` 独立许可本次未确认，因此未放入分发包；这不是所有上游内容的安全或法律背书，正式分发仍按公司流程检查许可及代码。

这些是技能说明、引用资料及随附脚本，不是项目 npm 依赖、Python wheels、模型权重或浏览器安装包。涉及项目 SDK、Python 库、Playwright 浏览器等，仍要使用你已有的内网依赖材料。上游针对 Claude 的 hooks／命令并不因此成为原生 Harness 插件；这次不自动安装它们。

## 五、导入内网 GitLab 与 Hub

1. 解压共享库。把 `skills/`、`CATALOG.json`、README 等提交到 **一个**内网 GitLab 技能仓库，放在现有 Hub 扫描的 skill 组下；不要为每个角色复制九份相同 Hub ID 的来源仓库。
2. 创建指向这次提交的 `v1.0.0` 标签，触发 Hub 对该 GitLab 来源同步。当前 GitLab 适配器支持递归发现 `skills/<id>/SKILL.md` 以及同目录 `nova.manifest.yaml`。资源 ID 已由 manifest 固定，不依赖 GitLab 仓库名称。
3. 在 Hub 搜索例如 `skill-affaan-m-nuxt4-patterns`、`skill-vercel-ai-sdk`，检查资源类型为 Skill、版本为 `1.0.0`、Runtime 为 `deepseek-harness`。若内网使用更旧的 Hub 适配器，先合并现有多 Skill 目录发现改动并验证；不要把“仓库推上去了”当成“Hub 已同步”。
4. 九个角色放在新的 `*-skill-pack` ID 下，不覆盖你之前的自定义角色。角色默认推荐这十个 MCP；资源 ID 变化通过上面的映射处理，MCP 二进制并不包含在 Skill ZIP 中。

内网进入 **nova-harness 根目录**，先校验：

```powershell
pnpm exec tsx scripts/import-desktop-roles.ts --hub http://你的Hub地址/api/v1 --directory E:/导入材料/roles --mapping E:/部署配置/mcp-id-mapping.json
```

脚本默认 dry-run，检查角色引用的技能、MCP、版本、运行绑定及继承，不写 Hub。全部资源同步到位后，确认输出，再显式写入并直接发布：

```powershell
pnpm exec tsx scripts/import-desktop-roles.ts --hub http://你的Hub地址/api/v1 --directory E:/导入材料/roles --mapping E:/部署配置/mcp-id-mapping.json --apply
```

这里的 publish 是资源可用操作，不是管理员审批。免登录 Hub 无须用户填 Token；若公司后来启用认证，脚本读取 `HARNESS_HUB_TOKEN` 环境变量。已发布的同版本不同内容会被拒绝，修改角色后要升级版本，不能覆盖不可变内容。

桌面刷新 **AI Hub → 角色组合**，选角色、解析组合、按项目勾选 optional 技术栈，再应用到指定会话。角色以默认 Skill 为基础，按需加入 Nuxt／React／Java 等，不把几十个 Skill 正文全部硬塞进系统提示词。角色应用后有其工具范围，所以需要的 MCP 必须在组合里；个人模板仍可删除／停用不需要的能力。角色团队沿用现有成员、任务与依赖配置，这次没有宣称完成新的拖拽任务图编辑器。

## 六、带入源码与验证范围

源码补丁按仓库分目录；有内网本地修改的文件请逐个比较合并，先留备份。Desktop 没有新增 npm 依赖或修改锁文件；安装引擎仍使用既有 `lib/engine.js`。合并后先做企业插件的增量 TypeScript 编译和 Host/Client bundle，再使用你已有开发运行时启动 Desktop；旧 EXE 不会因为源码变化而自动更新。最终员工安装包需要在合并后的仓库重新生成。

在 **super-harness 根目录** 编译企业插件，不必重装所有依赖：

```powershell
pnpm exec tsc -b apps/nova-enterprise/tsconfig.host.json apps/nova-enterprise/tsconfig.client.json
pnpm --filter @deepseek-ai/dsh-nova-enterprise run bundle
```

两个命令都退出成功后，从已经配置好部署环境的 PowerShell 启动。已有 prepared runtime 且版本一致时，开发启动脚本支持复用：

```powershell
pnpm --filter @deepseek-ai/dsh-desktop run start --reuse-runtime
```

此启动参数已有源码校验；本次未启动你的真实工作会话。若提示缺少 `runtime.json` 或 pnpm 版本不匹配，不要临时转公网安装，应指向之前带入并验证的完整运行时。此补丁不是安装版 EXE 的热更新程序。

本机已验证默认清单准入、真实官方 Loader + stdio MCP 的默认安装／配置／工具注册／停用／移除／重启恢复、批量配置整体验证与部分存储失败、界面组件行为，以及全部 136 个 Skill 的官方 Provider 发现和入口本地引用。没有内网业务账号，不能替你声称 Jira／Wiki／CodeGraph 的实际调用都已验收。

内网最后逐项确认：十个 ID 是否正确、来源下载是否仅内网、每个配置字段是否符合真实包要求、tools/list 与一次只读工具调用、停用／重启／重新启用、项目范围隔离、角色解析与团队成员使用、离线冷启动。UI/UX Python 脚本等按项目需要再运行，不把“Skill 发现成功”当成全部脚本已验证。
