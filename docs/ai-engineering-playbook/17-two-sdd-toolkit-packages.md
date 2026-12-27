# 17 · 两套都给你：OpenSpec 与 Spec Kit 离线工具包

## 17.1 交付的不是两个空模板

按 2026-10-19 官方发布版本分别准备：OpenSpec 1.14.3、Spec Kit 1.2.1。包括官方源码、运行依赖/离线 wheel、中文步骤，以及 CLI 为 DeepSeek Harness 生成的项目 Skill 示例。不往你的业务项目里自动安装，也不修改全局开发环境。

官方版本：[OpenSpec v1.14.3](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.3)、[Spec Kit v1.2.1](https://github.com/github/spec-kit/releases/tag/v1.2.1)。

| 材料 | 解压后怎样使用 | 运行前电脑需要什么 |
|---|---|---|
| `openspec-1.14.3-windows-offline-20261019.zip` | 已带 node_modules，执行包内 openspec.cmd | 本次按 Windows x64、Node 22.20.0 验证；未带 Node 安装程序 |
| `spec-kit-1.2.1-windows-py312-offline-20261019.zip` | Install-Offline.ps1 在本地 venv 安装 wheel，再执行 specify.cmd | Windows x64、完整 CPython 3.12；PS 路线需要 pwsh 7+；未带运行时安装程序 |

文件放在准备机 `D:\nova-package`，每个包远小于 2 GB，Bandizip 可以解压普通 ZIP。不要只复制源码 ZIP 就认为运行依赖全带齐。

## 17.2 OpenSpec 的实际步骤

假设工具解压在 D:\sdd-tools，业务评估目录和 Spec Kit 分开：

```powershell
. D:\sdd-tools\openspec\Enable-OpenSpec.ps1
openspec --version
openspec init E:\sdd-evaluation\openspec-project --tools dsh --language zh-CN --no-animation
```

启动器自带独立配置，启用 12 个官方工作流 Skill，关闭遥测。进入 Nova Agent 中的这个项目，让它使用 `openspec-propose` 整理本次需求；确认后再用 `openspec-apply-change`。核对和归档分别用 verify/sync/archive 工作流，按实际 Skill 名称调用。

## 17.3 Spec Kit 的实际步骤

```powershell
pwsh -File D:\sdd-tools\spec-kit\Install-Offline.ps1 -PythonExe '你的Python312路径\python.exe'
. D:\sdd-tools\spec-kit\Enable-SpecKit.ps1
specify version
Set-Location E:\sdd-evaluation
specify init spec-kit-project --integration dsh --script ps --non-interactive --ignore-agent-tools
```

在 Nova Agent 中打开这个项目，按需求逐步使用 `speckit-specify`、clarify、plan、tasks；确认后 implement，再 converge。constitution 用于项目原则，不必每个需求重新定义。命令在 Agent 中调用，不是把 `/speckit-*` 当 PowerShell 命令。

当前官方已提供 [DSH 集成](https://github.com/github/spec-kit/blob/v1.2.1/src/specify_cli/integrations/dsh/__init__.py)，不必先手写适配器。初始化时跳过 CLI 探测不等于绕过实际宿主验证：仍要确认 Skill 可发现、引用脚本可读取和运行。

## 17.4 两套可以同时给你，但同一需求不要双重指挥

它们的 Skill 名不同，技术上可以共存；问题是流程容易冲突：哪份规格是准的、哪个任务表更新、归档以谁为准？因此用同一个真实需求在**两个测试目录**比较，而不是在同一工作树交替让两套工具修改同一项需求。

选型比较时看：能否准确理解你们的业务、改需求是否留痕、前后端能否接手、测试是否有效、内网使用成本和团队是否愿意坚持。不要只比较谁生成的 Markdown 多。

两套默认都不能替你保证“独立 test-cases 目录 + 公司状态机 + 强制验收”。用附带 team-workflow 中的薄约定补足，真实用例映射到项目原生测试，强制检查放受信 CI。参见 [15 章](15-change-driven-development.md)。

## 17.5 最容易踩的坑

- 工具文本已下载，不代表模型服务可用；Nova 的内网模型与网络仍要配置好。
- 桌面已启动后，在另一个终端改 PATH 不会自动传给旧桌面；应正常退出旧进程，再从正确环境启动。
- Spec Kit 的 CPython 3.12 wheelhouse 不能当作所有 Python/OS 的通用依赖。
- 复制 Skill 时保留引用资源；CLI 驱动的 Skill 还需要 CLI 可执行，不是只放 SKILL.md。
- 项目源码依赖与这两套工具依赖是两回事，本工具包不替代业务工程 store。
- 第三方扩展、工作流目录、GitHub/Jira 操作按自身网络和权限要求运行；核心能离线不表示所有生态能力都离线。

本次验证范围和未验证项记录在工具包内 VERIFICATION.md；并非完整官方测试套件、真实模型端到端任务或企业生产验收。
