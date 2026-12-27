# Harness 风格的共享离线主题

统一学习站的视觉参考是本地 `super-harness/website/.vitepress` 使用的 VitePress 默认主题，不是桌面聊天界面。颜色参照本地 VitePress 1.6.4 的 `vars.css`，布局使用顶部导航、灰色侧栏、右侧目录、蓝色强调和深灰暗色模式。

`harness.css`、`layout.mjs`、`reader.js` 是唯一维护源；两套构建脚本会将 CSS／交互脚本同步到各自 tools 目录，并内嵌到 HTML。不要只编辑生成的阅读器或 tools 快照，否则下一次构建会覆盖。

```powershell
node docs/wiki/tools/build-wiki.mjs
node docs/ai-engineering-playbook/tools/build-handbook.mjs
```

这里只复用视觉规范与布局方式，不引入 Vue、VitePress 运行时、不新增依赖。阅读仍然支持直接打开本地 HTML；开发环境重新构建需要本仓库依赖与本目录。

主入口在 `docs/learning-center/site/index.html`；Nova Agent 与 Vibe Coding 现在是同一站的分区，导航和搜索共用索引。旧两处 index.html 仍生成同样内容，默认进入各自分区。管理汇报单独生成，不进入主站。内网请使用完整合并包，保留目录关系。重建主站不依赖汇报源；同时解压独立汇报包后可一并生成汇报页。
