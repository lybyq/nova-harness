# 团队产物约定（可随实际仓库调整）

## 一次 change 的内容

- proposal.md：原需求、现状证据、目标、非目标、影响、待确认项。
- specs/<capability>/spec.md：标准 OpenSpec delta；ADDED/MODIFIED/REMOVED Requirements，Requirement 下有 `#### Scenario`；用可观察行为表达。主规格是当前系统规则，本次 delta 是准备变化的规则。
- design.md：项目真实改动位置、决策、契约/权限/数据风险、回退。复杂项未决时不装作已定稿。
- tasks.md：`- [ ] 1.1 ...`，每项有验收方法/关联 AC/TC，合理拆分。
- test-cases/cases.md：TC ID、AC ID、前置、动作、可判断预期和测试层；不能以“正常”“无误”作为断言。
- test-cases/traceability.md：AC → TC → 真实测试路径/人工步骤 → 本次结果/证据；测试路径未核实时写待定位。
- status.json：id、revision、status、owner、baseCommit、approval、blocked、verification、delivery、relatedChanges。
- evidence/README.md：每次执行的命令、cwd、时间、退出码、修订、代码 commit/dirty 状态、结果/局限、脱敏日志或 CI 链接。旧修订证据保留，不能充作新修订结果。
- handoff.md：当前事实、剩余任务、疑点、下一动作与要读的文件。保持短小，不复制聊天。

## 状态

draft → ready → implementing → verifying → done；cancelled 记录取消原因。允许修订退回 draft/ready，说明原因。

ready 需要当前 revision 的真实确认；done 需要当前 revision 与代码对应的验证、验收/评审，并满足项目完成标准。blocked 是独立原因，不覆盖当前阶段。发布在 delivery 里记，不以 done 代替上线。

这些是文件约定，不是 OpenSpec 强制状态、锁、审批鉴权或 CI。不要声称仅靠 JSON 就能保证不能跳过。

## 多人和长期维护

需求 ID 不随状态改目录名；归档遵循实际工具并更新引用。一个 change 指定协调人，任务明确负责范围，避免同时编辑同一文件；跨仓库关联基线与 MR。读取相关规格和测试，不全量加载历史。

不重建未涉及模块，不为一行文案强制填写完整大文档。测试设计与自动测试分工，不把手动用例表说成已执行的自动化测试。
