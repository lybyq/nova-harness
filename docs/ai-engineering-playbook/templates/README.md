# 模板使用说明

模板中的 `待填写` 需要项目 Owner 填真实内容，不是可以直接执行的值。建议每个任务只保留需要的部分，避免表格负担。

| 文件 | 放在哪里／怎么用 |
|---|---|
| [AGENTS.md](AGENTS.md) | 按工具约定调整，作为仓库级 Agent 指引 |
| [module-context.md](module-context.md) | 放到选中模块；每次架构变化检查 |
| [change-spec.md](change-spec.md) | `specs/任务编号/spec.md`；产品、开发、测试共同确认 |
| [agent-task.md](agent-task.md) | 每个写任务一份；复制给 Agent 或由其明确读取 |
| [merge-request.md](merge-request.md) | 改成 GitLab MR 模板；证据与实际 commit 一致 |
| [handoff.md](handoff.md) | 换人／跨天／中断前保留进展；不含秘密 |
| [contract-change.md](contract-change.md) | 跨团队接口、事件、数据契约变更 |
| [adr.md](adr.md) | 只记录值得长期保留的设计决定 |
| [team-weekly-review.md](team-weekly-review.md) | 每周复盘质量、等待、返工和成本 |
| [gitlab-ci.example.yml](gitlab-ci.example.yml) | 示例，需内网镜像与受信配置；不替换现有 CI |
| [run-project-checks.mjs](run-project-checks.mjs) | 复制到目标仓库 `.ai/` 后由 Owner 填真实检查，默认失败 |
| [CODEOWNERS.example](CODEOWNERS.example) | 按实际目录／用户改写；单独配置平台权限和评审规则 |

本目录没有替你修改主仓库的 GitLab 设置。CI 示例故意不提供“假绿”检查：没接真实项目命令就不通过。业务仓库的 CI 配置还必须由可信 Owner 审查和保护。
