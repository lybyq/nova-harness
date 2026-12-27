# 文档参考示例

这些示例用于说明当前格式，不是预先发布到内网的真实资源。校验通过只证明相关数据格式和本地约定，不能代替构建、协议、业务权限、签名或兼容测试。

| 示例 | 内容 | 还需要做什么 |
|---|---|---|
| company-review | 可读 Skill 与 GitLab 清单 | 放入批准来源，打标签并同步 |
| wiki-mcp-package.json | npm 元数据格式 | 实现并构建真实 Server，核对变量与命令 |
| wiki-mcp-adapter.json | 准备脚本的外置输入 | 修改真实包坐标，不是 Hub 在线覆盖配置 |
| frontend-role.json | RoleProfile | 同步引用能力后保存、校验、发布 |
| frontend-qa-team.json | 桌面团队模板 | 存在 frontend / qa 角色及可用团队服务 |
| native-plugin | 返回清单的 Host 插件 | Nova 作者 SDK 环境、发布、兼容与卸载测试 |
| engineering-bundle | Bundle 声明与 patch | 安装示例依赖，验证 Profile 组合 |

## 两类插件例子的区别

`native-plugin` 使用 Nova 作者 SDK，适用于经 Hub 加载并提供能力归属上下文的 Host。Bundle 示例改用包内纯官方事件插件，不依赖该 SDK。两者展示不同扩展路径；均未在真实安装包和内网运行验收。Bundle 若要组合 SDK 工具，还需明确设计并验证归属上下文，不能只把该工具插件名称放入 patch 就认为完成。

示例不写入实际 Token。`compatibility` 为当前基座示意范围，发布前应建立自己的验证矩阵。Node MCP 的 `dist/server.js` 未在本材料提供，不要把元数据样例误当成可运行 Wiki Server。
