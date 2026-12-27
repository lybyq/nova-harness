# 16 · 不从零造流程：SDD / TDD 工具与 Skill 怎么选

需要两套工具本体与依赖材料，直接看 [17：OpenSpec 和 Spec Kit 工具包](17-two-sdd-toolkit-packages.md)。下面保留选型调研；“本次没有安装完整 CLI”指前一轮调研，工具包的实际运行验证单独记录。

## 16.1 我的选择：一个规格来源，配一组实现纪律

针对你们“已有项目、多人长期开发、内网、Nova Agent”的情况，建议先选 **OpenSpec 作为规格/变更主线，按需搭配 Superpowers 的 TDD、调试与验证 Skill**。如果团队更喜欢覆盖项目原则、计划、任务到收敛的统一套件，选 Spec Kit 也合理。不要让两个 SDD 工具同时维护同一需求的权威规格。

这是适配你场景的工程判断，不是公开性能排名。2026-10-19 核对了官方仓库、官方文档、skills.sh 榜单与 TDD Skill 正文。工具有实际工作流不等于安装后就能自动正确交付；星数/安装量也不是企业稳定性或安全认证。

| 候选 | 它主要负责什么 | 对你是否合适 | 别误解成什么 |
|---|---|---|---|
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | 按 change 保存 proposal/specs/design/tasks，管理规格增量和归档 | 优先考虑：能围绕老项目的一次变更介入 | 不是测试运行器、强制审批系统或默认包含你要的 test-cases |
| [GitHub Spec Kit](https://github.com/github/spec-kit) | 项目原则、需求、计划、任务、实现与收敛；可扩展过程 | 希望统一更多研发过程的团队可选 | 不是只能做新项目，也不只是一个 Markdown 模板 |
| [Superpowers](https://github.com/obra/superpowers) | 一组可组合研发 Skill：澄清、规划、TDD、调试、验证等 | 补实现纪律；先选择需要的 Skill | 整包自动行为、宿主 hook、子 Agent 能力不保证在 DSH 原样兼容 |

**SDD 管“要什么与改了什么”；TDD 管“实现前怎样证明缺口、实现后怎样验证”；Git/CI 管“多人协作时怎样可信地交付”。** 不存在只装一个叫 vibe coding 的 Skill 就能替代三者的捷径。

## 16.2 OpenSpec：最贴近你想要的文件夹

官方默认示例围绕 `propose → apply → archive`；生成的是 proposal、规格、设计与任务。当前主规格和变更 delta 分开存，支持开发中调整方案。[官方说明](https://github.com/Fission-AI/OpenSpec/blob/main/README.md)

团队补充以下约定即可开始，不需要先改 OpenSpec 核心：

- 每次需求产生稳定 change ID；按 [15 章](15-change-driven-development.md) 补 status、test-cases、handoff。
- 规格场景有 AC 编号；测试设计有 TC 编号，映射到实际测试或人工验收。
- 创建文件时只代表草稿；确认、有效 Red、Green、验收结果分别记录。
- 验收/合并满足团队条件后，再同步主规格、归档；不能用“归档成功”冒充发布成功。

OpenSpec 的 config 支持注入项目背景、artifact 规则，自定义 schema 则可以增加依赖关系和产物。这些提示规则本身不是可强制的 CI 检查。本次启动包只提供配置与薄 Skill，没有冒充已经跑通自定义 schema。[官方定制文档](https://github.com/Fission-AI/OpenSpec/blob/main/docs/customization.md)

实施时先用默认 schema，减少维护面。等团队确认 test-cases 是稳定产物，再 fork schema，把 test-cases 纳入 artifact 依赖并用 `openspec schema validate` 验证；不要仅在 tasks 中写一句“已测试”就算形成门禁。

## 16.3 与 DeepSeek Harness / Nova Agent 怎样接

本地源码 `packages/skill/skill-filesystem/README.zh.md` 已核对：项目 `.dsh/skills` 与 `.agents/skills` 都是发现根，前者优先；每个 Skill 是直接子目录下的 `SKILL.md`，frontmatter 至少有 name/description。**不要多套一层 `skills/superpowers/skills/...`，深层目录不会自动递归发现。**

**已经查到原生 DSH 目标，不必先自行发明适配器。** OpenSpec 在线 [支持矩阵](https://openspec.dev/docs/supported-tools) 列出了 `dsh` 目标和 `.dsh/skills`。仓库旧版支持说明存在遗漏，但继续核对固定快照的 [真实注册代码](https://github.com/Fission-AI/OpenSpec/blob/c794978f4f8845ce59693373c9dd882ee776588c/src/core/config.ts)，确认有 `value: 'dsh'`、`skillsDir: '.dsh'`。这证明该源码快照有此实现，不代表任意旧 npm 版本也都有。

稳妥路径是：**固定 CLI 版本 → 查该版本 help → 使用支持的 `dsh` 目标生成 `.dsh/skills` → 在实际 Nova Agent 会话验证发现和调用。** 如果带入的旧版没有 dsh，但支持通用 `agents` 目标，可以生成 `.agents/skills`，本地 DSH 同样支持这个根；避免两个根安装同名 Skill 导致覆盖。

示意命令（供你准备固定版本后执行，本次没有执行安装）：

```powershell
# CLI 已经随内网开发工具提供后，在实际业务仓库根目录执行
openspec --version
openspec init --help
openspec init --tools dsh
# 仅当固定旧版本没有 dsh 而支持 agents 时，才改用 agents 目标
```

初始化是写文件操作，先检查 Git diff，保留原配置。然后在 Nova Agent 的 Skill 选择里确认生成的 `openspec-*` 可见，按实际名称调用；`/opsx:propose` 是特定宿主的命令表现，不能保证每个桌面端都支持相同拼写。让 Agent 使用同名 Skill 也可以，最终以目录内容与实际调用结果为准。

Nova 角色只负责组合“哪些方法 Skill 与工具可用”；项目本次做哪项需求、状态和证据留在业务 Git 仓库。Hub 不应替所有项目共享一个“正在实现”的 status。

## 16.4 Superpowers：先挑这些，不必整包绑定行为

| Skill | 用在哪一步 | 带入前检查 |
|---|---|---|
| `brainstorming` | 需求还模糊，先明确目标与设计 | 需求已经确认时不必反复重开规划 |
| `writing-plans` | 把确认后的方案拆成可验证任务 | 引用现有 change，不另造一套冲突规格 |
| `test-driven-development` | 功能/Bug 的 Red → Green → Refactor | 连同它引用的 `writing-good-tests.md` 等资源一起带入 |
| `systematic-debugging` | 故障先找证据和原因，再修 | 不把缺依赖当作业务 Red |
| `verification-before-completion` | 收尾前真实运行检查 | 不能仅引用以前的日志宣称当前成功 |
| `requesting-code-review` | 有适配的 Reviewer/审查环境时 | 宿主专用工具、Agent 名称与命令需适配 |

这些目录可在 [官方 skills 源码](https://github.com/obra/superpowers/tree/main/skills) 找到；[skills.sh 的 TDD 条目](https://skills.sh/obra/superpowers/test-driven-development) 可以作为发现入口。不要误下载同名 fork 后认为来自 obra 官方。

TDD Skill 明确要求先看到与行为缺口有关的失败，再做最小实现；验证 Skill 要求完成声明有新证据。这些纪律有用，但 Skill 中也存在强硬的删代码重来建议、宿主假设和关联资源。企业采用时要适配：**不删除他人已有/未提交代码，不强迫重写遗留项目，不把通用 Skill 当作额外授权。** 应保留上游来源、版本和团队适配差异。[TDD 源码](https://github.com/obra/superpowers/blob/main/skills/test-driven-development/SKILL.md)、[验证源码](https://github.com/obra/superpowers/blob/main/skills/verification-before-completion/SKILL.md)

完整 Superpowers 包含更多编排和宿主集成。只复制 Skill 正文，不等于那些 hook、托管插件和子 Agent 机制也已接入 Nova。要先跑“发现 → 正文/资源读取 → 一次真实任务 → 测试执行 → 结果检查”的兼容性验收，再发布到内网 Hub。

## 16.5 Spec Kit 是另一条合理路线，不用照旧印象选

当前官方 README 不止旧版 specify/plan/tasks，已描述 `implement → converge` 以及可选的 Bug/想法评估扩展；CLI 依赖 Python 3.11+、uv 和受支持的 Agent。老项目也有专门指南。不要把某篇早期教程的命令当作所有新版本的真实流程。[官方当前 README](https://github.com/github/spec-kit)

如果你们更希望把组织规则、模板和更多过程统一在一套工具里，评估它；如果现在最需要“老项目每次需求留清晰规格与增量”，我的默认建议仍是从 OpenSpec 开始。两者都可以带入内网，不代表依赖准备工作一样。

Spec Kit 也提供 [隔离网络安装说明](https://github.github.io/spec-kit/install/air-gapped.html)。需备齐 Python/uv、包与模板/扩展来源的本地镜像，不是把一个 Git 仓库 ZIP 复制进去就万事大吉。

## 16.6 内网打包与验收清单

1. 外网挑一个明确 tag/commit，审查 LICENSE、Skill 正文、脚本、资源引用及下载行为；保留来源与 SHA256。
2. OpenSpec 若要运行 CLI，准备精确版本 npm 包与完整依赖闭包、匹配 Node；不能只带全局命令的快捷方式。不要在内网运行 `@latest` 或每次 `npx` 临时联网。
3. Skill 通常是文本与资源，但其中命令可能调用外网。检查外链、运行脚本和所需本地工具；禁用不需要的遥测，按已固定版本的文档确认，例如 `OPENSPEC_TELEMETRY=0`。
4. 固定模板生成器和 Skill 的版本，先用测试业务仓库验证；记录“能发现”“能读取资源”“能生成草稿”“能跑本项目测试”，不要只检查安装成功。
5. 再按 Hub 的能力元数据规范发布适配后的 Skill。成熟上游 Skill、团队薄适配和项目自己的规则分别维护，避免升级时把公司约定覆盖掉。

本次只交付文档和一个自有便携工作流 Skill，**没有捆绑、安装或声称验证过完整第三方 CLI 与宿主插件**。如要选择某套工具真正部署，应另外锁版本并完成依赖打包和宿主验收。

## 16.7 本次核对的源码快照

| 项目 | 2026-10-19 读取到的 main SHA | 用途 |
|---|---|---|
| OpenSpec | `c794978f4f8845ce59693373c9dd882ee776588c` | 工作流、schema、DSH 注册实现与支持文档遗漏 |
| Spec Kit | `c6a4c18f1d01a8bec241c618eb6dfea952508744` | 当前功能与流程核对 |
| Superpowers | `bb92a77741419a4ab5f06e711a283343f1ada0c3` | Skill 内容与安装边界 |

以上是调研可追溯快照，不是推荐未经测试直接上线的版本。工具更新后，按固定版本重新核对命令。我们没有用安装量/星数替代兼容测试，也没有实测得出提效百分比。
