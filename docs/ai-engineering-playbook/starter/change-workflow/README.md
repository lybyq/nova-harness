# 把一次真实需求交给 Agent：便携启动包

这不是新的 SDD 框架，也不是已经安装的 OpenSpec。它补上团队需要的“规格 → 用例 → 任务 → 状态 → 交接”，可以先作为文件工作法使用，再和固定版本的 OpenSpec 配合。

## 文件与复制方法

- [团队工作流 Skill](skill/requirement-change-workflow/SKILL.md)：把整个 `requirement-change-workflow` 目录复制到**实际业务仓库**的 `.agents/skills/`；Nova/DSH 已加载 filesystem Skill provider 时能扫描这一层。不要直接复制到当前文档仓库的 Skill 根。
- [OpenSpec 配置样例](openspec-config.example.yaml)：只把适用部分合并到实际 `openspec/config.yaml`，不要覆盖已有配置。技术栈和检查命令需按真实仓库填写。
- [已填写的需求草案](example-change/proposal.md)：可以查看 AI 第一轮应该交出什么；`specs/`、`test-cases/` 都已给出业务内容，而不是只有空标题。
- [状态样例](example-change/status.json)：故意保持 draft、未确认、未运行。没有自动状态服务、桌面看板或强制门禁。

示例不是对真实采购源码的调查结果。使用时让 Agent 在真实代码中核对，替换不适用的规则；不要复制过去就标 done。

## 你发给 Agent 的第一条话

```text
使用 requirement-change-workflow，先规划不要改业务代码。
项目/模块：<你的现有项目和模块>
当前问题：<谁遇到什么问题>
本次希望：<可观察行为>
不改什么：<范围与兼容边界>
给你参考：<需求描述、截图或接口说明，不能放密码>
先读项目；复述需求，生成 openspec/changes/<需求号>/ 下的
proposal、specs、design、tasks、test-cases、status、handoff。
如果仓库已有 SDD 工具和目录，以已有规范为准，不创建冲突的第二套。
请标出待确认项、代码证据和推荐验收方式，等我确认再实施。
```

你确认后：“确认当前 r1；按任务先补关键测试并观察有效失败，再最小实现。每步更新任务和交接，未运行的检查如实列出。”改需求：“规则改成……，先分析受影响 AC/TC，增加修订并重新确认，不要沿用旧测试通过记录。”

## 与成熟工具的关系

OpenSpec 默认产物保持原样。这个薄 Skill 负责补充用例映射、状态和接手约定，不替代上游 CLI，也不定义自创的官方协议。文件存在不能证明行为正确；测试命令和 Git/CI 才能提供可复现证据。

复制 Skill 后在实际 Nova 会话检查：目录可见 → 正文可读 → 引用资源可读 → 一次需求产物正确 → 能运行项目真实测试。完整上游工具的离线依赖不在本包中。
