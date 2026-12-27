# DeepSeek Harness 官方／社区桌面版：版本与核心界面对比

核对日期：2026-10-07（北京时间）。面向 Nova Desktop 的选型参考。

## 1. 先看结论

官方已经提供桌面基础体验、插件、自动化和执行轨迹，不能再按“官方只有命令行、社区才有桌面”来比较。社区更明显的价值是把技能、插件、模型协作、任务看板、Git 和远程开发整合成工作台；不是另造一个更强的 Agent Loop。

本文的“社区版”特指 [ningbainb/deepseek-harness-desktop](https://github.com/ningbainb/deepseek-harness-desktop)，其集成的 UI 扩展还来自 [zhu1090093659/dsh-web](https://github.com/zhu1090093659/dsh-web)。不是所有社区项目的总称。

## 2. 最新版本与证据边界

| 对象 | 核对到的版本 | 发布时间（北京时间） | 注意事项 |
| --- | --- | --- | --- |
| 官方 DSH 仓库最新 Release | `dsh-v0.2.1-alpha.1` | 2026-10-03 14:42:19 | 预发布；这是 DSH 发布标签，不等于官网桌面安装包版本 |
| 社区 Desktop 最新 Release | `desktop-v5.0.1` | 2026-10-07 02:22:28 | 社区桌面应用版本，不能和官方 Runtime 的数字直接比较 |
| 社区 5.0.1 内置官方 Runtime | `@deepseek-ai/dsh@0.2.0-rc.2` | 由社区锁定 | 新版官方 Runtime 尚不能视为已经被该社区包适配 |

来源：[官方 Release](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.1-alpha.1)、[社区 Release](https://github.com/ningbainb/deepseek-harness-desktop/releases/tag/desktop-v5.0.1)。

截图口径：

- 官方图片来自 [官方产品页](https://www.deepseek.com/harness/)，是官网公开界面与交互演示截图，未宣称是本机运行最新 alpha 的截图。
- 社区 5.0.1 图片来自维护者公布的 Windows 隔离运行采集；配置页由真实原生窗口与内嵌 WebContents 同步采集合成。不是我独立启动安装包验证，也不是 macOS/Linux 截图。
- 最新社区图片于发布后单独提交，提交为 `1dbd6d7abd93b07c1a1b017e007c89bb0a1a36a5`；因此从 `desktop-v5.0.1` 标签访问图片会 404，应使用该文档提交。见 [截图来源目录](https://github.com/ningbainb/deepseek-harness-desktop/tree/1dbd6d7abd93b07c1a1b017e007c89bb0a1a36a5/docs/screenshots/desktop-5.0.1)。
- 看板、Git 图谱是 README 延续展示的历史功能截图，明确不当作 5.0.1 最新布局。

## 3. 哪些是社区加强，而不是社区独有

| 能力 | 官方已有的基础 | 社区加强点 | 对 Nova 的建议（设计判断） |
| --- | --- | --- | --- |
| Agent 执行与协作 | Agent、Subagent、智能体团队；插件页已有对应设置 | 把 Agent Team 与主控／执行模型分工放在同一配置页 | 复用原生协作，只增加企业角色组合 |
| 插件 | 添加、管理、启停；Creator 可对话创建插件 | 拓展坞统一发现、配置和恢复入口 | 借鉴入口，能力目录改接内网 Hub |
| Skill | 原生 Skill 能力 | 项目、DSH、Agents 技能统一目录与界面 | 复用发现逻辑，补 GitLab 精确版本与配置引导 |
| 自动化 | 官方已有计划执行 | 多列任务看板、Task Run／Evidence、后台调度整合 | 借鉴任务生命周期，避免重复做调度内核 |
| Git／文件 | 官方可读写项目与提供文件工作面 | Git 图谱、分支关系、Worktree 等扩展 | 按需引入，不要求普通用户理解全部 Git 操作 |
| 模型与费用 | 原生模型及 Subagent 配置 | 主控／执行模型配置、成本策略、统一用量入口 | 企业模型网关与预算规则独立实现 |
| 远程开发 | 不在本文证据范围内断言官方完全没有 | 社区集成 SSH／SFTP／端口转发等入口 | 首版可后置；启用前必须接权限审批 |
| 个性化 | 官方原生外观 | 多套皮肤、桌宠；5.0.1 新用户默认回到官方外观 | 首版只保留简洁企业主题 |
| 企业能力 | 本文未验证内网 Hub／SSO／审计完整方案 | 不能把社区市场等同企业能力中心 | Nova 自建身份、来源、凭据、审批与审计闭环 |

基础与增强证据：[官方产品页](https://www.deepseek.com/harness/)、[官方 Desktop 文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md)、[社区 README](https://github.com/ningbainb/deepseek-harness-desktop/blob/main/README.md)、[社区架构与能力文档](https://github.com/ningbainb/deepseek-harness-desktop/blob/main/docs/desktop.md)、[社区 UI 扩展目录](https://github.com/zhu1090093659/dsh-web/blob/dev/README.en.md)。“社区加强”不表示官方没有可编程实现路径，也不表示每项效果已经独立验收。

## 4. 主界面：差异主要在入口，不在聊天内核

### 官方：工作区、会话、插件与自动化

官网交互预览，可见权限档位和模型选择。没有本机版本号可供绑定。

![官方主界面](research-assets/2026-10-07-dsh-comparison/official-overview.png)

### 社区 5.0.1：默认原生外观，增加工作台快捷入口

维护者最新 Windows 采集图。左下增加消费、智能操控、模型协作、拓展坞；桌宠属于可选体验。

![社区 5.0.1 主界面](research-assets/2026-10-07-dsh-comparison/community-5.0.1-main.png)

工具展开后的任务看板、SSH、插件、技能中心：

![社区 5.0.1 展开侧栏](research-assets/2026-10-07-dsh-comparison/community-5.0.1-sidebar.png)

## 5. 插件与配置：Nova Hub 最值得借鉴的部分

### 官方：插件管理已经存在

官网公开图片，可见智能体团队、终端、Agent 循环、Subagent 等插件及配置说明。这证明团队协作和子模型配置不是社区凭空新增的能力。

![官方插件管理](research-assets/2026-10-07-dsh-comparison/official-plugin-manager.png)

### 社区 5.0.1：统一拓展坞

“已安装／创意工坊／设置”以及“插件自带配置”集中在一个界面。该采集环境显示已安装数量为 0，不能据此推断市场安装成功率。

![社区 5.0.1 插件中心](research-assets/2026-10-07-dsh-comparison/community-5.0.1-plugins.png)

对 Nova 的启发：统一“AI Hub → 已安装 → 能力详情 → 配置”入口，但私有 npm／GitLab 下载、Jira／Wiki 凭据和工具授权仍由 Nova 管理。市场里搜到包，不等于企业账号已经授权；缺配置时应进入配置向导，而不是显示虚假的“可用”。

## 6. Skill：统一发现与导入

社区 5.0.1 技能中心同时显示项目／用户来源，提供目录导入与打开入口。图中的 56 项是采集环境内容，不是人人安装后都有 56 个内置技能。

![社区 5.0.1 技能中心](research-assets/2026-10-07-dsh-comparison/community-5.0.1-skills.png)

对 Nova 的启发：保留统一目录和作用域展示，添加企业 Hub 搜索；安装、配置、启用应区分状态。用户只需选角色，不必手工理解技能落盘目录。

## 7. 模型协作：配置体验加强

社区 5.0.1 同页配置 Agent Team、主控模型、执行模型和成本策略。原生团队协作与社区性价比模式可以分别开启，不要将两者混称为 Nova Role。

![社区 5.0.1 模型协作](research-assets/2026-10-07-dsh-comparison/community-5.0.1-collaboration.png)

对 Nova 的启发：Nova Role 描述 MCP／Skill／Plugin／提示词及权限组合；是否多代理、使用哪个执行模型，是角色中的可选执行策略，而不是角色的全部含义。

## 8. 自动化与任务看板

### 官方：按计划执行已经是原生能力

官网演示每周运行项目测试、汇总失败项，含计划创建和等待触发状态；不是本机任务实际执行结果。

![官方自动化演示](research-assets/2026-10-07-dsh-comparison/official-automation.png)

### 社区：增加多列工作管理

以下是历史截图，用于看清“待规划／待办／进行中／已完成／已失败”工作流；不要把背景皮肤当作 5.0.1 默认外观。

![社区任务看板（历史功能图）](research-assets/2026-10-07-dsh-comparison/community-task-board-historical.png)

## 9. Git 与调试：两种不同增强方向

### 社区 Git 图谱（历史功能图）

用于直观查看提交与分支关系；不是 Git 操作权限或合并安全性的证明。

![社区 Git 图谱（历史功能图）](research-assets/2026-10-07-dsh-comparison/community-git-graph-historical.png)

### 官方执行轨迹

官网展示工具调用与时间线。官方最新发布还加强了开发者诊断，不应因为社区入口更多就舍弃原生调试链路。

![官方执行轨迹](research-assets/2026-10-07-dsh-comparison/official-trace.png)

## 10. 社区 5.0.1 本次主要变化

本次更偏体验与稳定性：默认原生皮肤、侧栏工具折叠、拓展坞暗色可读性、流式渲染减负、托盘与升级保护；不是重写 Agent 引擎。[5.0.1 发布说明](https://github.com/ningbainb/deepseek-harness-desktop/releases/tag/desktop-v5.0.1)

官方 `0.2.1-alpha.1` 则新增或加强实验性 Mods 兼容、插件创建入口、自动化原生接入与开发者诊断；因此社区 5.0.1 的界面更完整，不代表其内置 Runtime 比官方最新。[官方发布说明](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.1-alpha.1)

## 11. Nova 的取舍建议

建议维持“官方基座＋选择性社区扩展＋Nova 企业层”。优先吸收统一配置、技能发现、任务看板和 Git 图谱；暂缓皮肤、桌宠、QQ Bot、远程手机等非企业首版必需项。

不要整体复制社区默认供应商、市场、更新源或权限预设。尤其社区架构文档说明主 Runtime 可经一次确认长期采用 `danger-full-access`／`never`；这不能直接成为内网 Jira／Wiki 的企业安全策略。插件来源可信、凭据保管、工具审批与服务端资源权限需要分别控制。[社区安全边界说明](https://github.com/ningbainb/deepseek-harness-desktop/blob/main/docs/desktop.md)

这是一项选型建议，不是已经完成兼容验收的结论。引入任一社区包前应固定版本／提交并验收官方 Runtime 契约、权限行为、安装回滚及内网断网启动。

本机 `E:\ai\deepseek-harness` 当前提交仍为 `ddefc45fbc`（`0.1.6-alpha.2` 发布合并），与本次线上版本不同；本次没有修改或升级它。

## 12. 图片来源清单

本地 PNG 是对公开官网演示或公开图片的浏览器截屏，只做浏览器显示缩放，没有生成假界面或填充虚构操作结果。

| 本地图片 | 原始公开来源 |
| --- | --- |
| `official-overview.png`、`official-automation.png`、`official-trace.png` | https://www.deepseek.com/harness/ |
| `official-plugin-manager.png` | https://www.deepseek.com/harness/images/feat-plugins-zh.webp |
| `community-5.0.1-main.png` | 上述固定文档提交的 `docs/screenshots/desktop-5.0.1/main.png` |
| `community-5.0.1-sidebar.png` | 同目录 `sidebar-expanded.png` |
| `community-5.0.1-plugins.png` | 同目录 `plugins.png` |
| `community-5.0.1-skills.png` | 同目录 `skills.png` |
| `community-5.0.1-collaboration.png` | 同目录 `collaboration.png` |
| `community-task-board-historical.png` | 社区仓库 `docs/screenshots/09-task-board.png` |
| `community-git-graph-historical.png` | 社区仓库 `docs/screenshots/04-git-graph.png` |

社区图目录和采集口径见 [README](https://github.com/ningbainb/deepseek-harness-desktop/blob/1dbd6d7abd93b07c1a1b017e007c89bb0a1a36a5/README.md)。
