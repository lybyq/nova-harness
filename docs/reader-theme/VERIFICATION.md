# 双文档主题统一验收

> 以下为合并前换肤的历史记录。当前交付改为统一学习站，新增实训并拆出汇报；本次只做了文件和 Node DOM 检查，没有重新声称浏览器视觉验收通过。最新记录在 `docs/learning-center/VERIFICATION.md`。

日期：2026-10-18。

- 参考：本地 DeepSeek Harness 文档站的 VitePress 默认主题；只读参考源码，未改 super-harness。
- 统一：背景、颜色、字体、顶部切换、侧栏、目录、Hero、卡片、表格、代码、搜索和主题开关。
- 维护方式：CSS、页面壳、交互脚本只有一份源；两套工具目录为构建时同步的快照，阅读页内嵌资源。
- 静态：两份快照字节一致；两本阅读器和领导独立页均内嵌同样 CSS／脚本；两本切换链接目标存在；不加载远程运行资源。
- 浏览器：11＋9 个章节 × 5 种宽度，共 100 组章节导航与横向容纳检查通过；搜索、目录、主题与可访问状态、移动菜单、Escape、打印通过。独立领导页额外通过 390／1440 宽度检查。
- 人工视觉：已查看最终两套浅／深首页、正文、领导页、移动首页与带遮罩的菜单截图；层级与间距正常，结果通过。
- 原有图解：保持冻结 HTML 和图解收据不变，没有把图解的独立阅读器也换皮。
- 范围：仅文档表现与阅读交互；未改业务应用、桌面 Agent 核心、现有配置，没有提交或推送。

阅读无需服务器、Node 或安装依赖；开发时重新生成需要完整仓库现有依赖和共享主题目录。不要只复制 HTML 丢掉 Markdown、图片、示例；合并包保留 `wiki`、`ai-engineering-playbook`、`reader-theme` 三个并列目录。

本地复查命令：

```powershell
node docs/wiki/tools/build-wiki.mjs
node docs/ai-engineering-playbook/tools/build-handbook.mjs
node docs/wiki/tools/check-wiki.mjs
node docs/ai-engineering-playbook/tools/check-materials.mjs
node docs/reader-theme/check-theme.mjs
```
