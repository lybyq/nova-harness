# 统一学习站与实训验收

## 2026-10-19：两套官方 SDD 工具材料

按用户要求分别准备 OpenSpec 1.14.3 和 Spec Kit 1.2.1 官方源码及离线运行材料，输出到 D 盘。新增 17 章说明；统一站当前 29 章，文件/DOM 检查通过，未做新一轮浏览器视觉验收。

OpenSpec 在拒绝 Node socket/TLS/fetch 的测试进程中初始化成功，生成 12 个 DSH Skill；创建 change 与状态查询通过。Spec Kit 的 43 个 wheel 按官方 SHA256 校验后，在全新 venv 以 no-index/require-hashes 安装成功，pip check 通过；拒绝 Python 网络连接后，DSH 初始化仍通过，生成 10 个 Skill。

工具均安装在独立交付目录，没有全局安装、提交、推送、发布或修改业务项目依赖。完整来源、固定版本、运行时要求和验证局限记录在各工具包 VERIFICATION.md。模型/桌面端到端和企业生产验收未做；不声称所有第三方生态能力均可离线。

---

## 2026-10-19：需求驱动工作流补充

新增 15/16 两章：真实需求输入、主规格与变更 delta、specs/test-cases 分工、生命周期、修订、长期交接，以及 OpenSpec/Spec Kit/Superpowers 调研选型。增加便携 Skill 与采购列表需求草案；没有在用户环境安装 Skill/CLI，也没有改采购业务实现。

本次实际运行：

- 统一构建 28 章（Nova 10、Vibe 17、总入口 1）；旧入口同步。
- 文件检查 257 个链接/锚点；28 章 Node DOM 路由、搜索、主题、菜单通过。
- 共享主题检查 3 个入口通过；材料检查 79 个原稿本地链接、13 个脚本语法通过；原 Node Red/Green 与评测示例回归通过。
- `check-change-starter.mjs` 验证 Skill YAML/名称/资源链接、OpenSpec 配置 YAML、2 个 AC 与 7 项用例设计、draft/not_run 初始状态。仅验证材料，不表示业务行为或宿主调用成功。
- 技能自带 Python 校验器尝试运行，但本机 Python 环境缺少 PyYAML；未自动安装依赖。使用仓库已有 Node yaml 完成上述替代结构检查，不声称原校验器已通过。
- 官方来源按当日 main SHA 留痕；核对到 OpenSpec `src/core/config.ts` 有 dsh 目标。没有执行第三方 CLI、完整插件或企业离线安装验收。

没有本次浏览器视觉检查，也没有重跑未改动的 Vue/Nest 全量 28 项测试。下方 2026-10-18 项目记录保持为历史，不改成今日重新执行。

复现新增材料校验：`node docs/ai-engineering-playbook/tools/check-change-starter.mjs`。

---

日期：2026-10-18。

## 本次真实执行

| 项目 | 结果 |
|---|---|
| 统一构建 | 26 页：总入口 1、Nova 10、Vibe 15；旧两个 URL 仍进入对应分区 |
| 内容加强 | 新增实训 09～14 章、完整 Vue 前端／Nest 后端、已填写规格／任务／MR／验收材料 |
| 汇报拆出 | 原稿移到 leadership-brief，主站无该章节、导航或搜索结果；独立 HTML 可阅读 |
| 文件检查 | 234 个生成链接／锚点；资源存在，禁止远程运行依赖 |
| Node DOM 单元检查 | 26 章路由、跨分区搜索、汇报不可搜索、主题和菜单通过 |
| 实训类型检查 | `pnpm run typecheck` 通过，分别检查 API TS 与 Vue TS |
| 实训自动测试 | 7 文件、28 项通过：表单、查询、租户、权限、幂等、状态、事务、HTTP、两个连接 |
| 真实 HTTP | Nest 随机本机端口＋SQLite，认证拒绝、只读拒绝、并发同版本只成功一次 |
| 旧／新演进 | 同样租户和乱序断言：旧实现 exit 1 且为 AssertionError，现实现 exit 0 |
| 前后端构建 | Nest TS 输出与 Vite 前端构建成功；后端后续局部修改已重跑 HTTP 与 TS 编译 |
| 依赖材料 | 独立 pnpm 10 锁文件生成；未修改业务仓库包或锁 |

## 验证边界

Node DOM 不是浏览器布局引擎。没有把此轮合并后的页面标成已完成真实浏览器视觉、键盘或 E2E 验收，也没有继续复用旧版 100 组截图结论。原有截图和冻结图解仅作为历史材料。

项目测试里的 DOM 是行为模拟；HTTP 并发是单进程，SQLite 两连接也不是多进程压力测试。没有替企业完成 SSO、多实例 PostgreSQL、生产授权、网络隔离、压测、部署、备份或恢复验证。

SQLite 在 Node 22 提示实验特性；固定 Vitest 3 分环境选项有弃用提示，未来升级应迁移 projects。提示没有被隐藏，也不是业务测试失败。

源码包不带 node_modules。本机验证复用已安装依赖，创建的目录链接不进入交付；内网仍需要自己的私有源或完整可用 store。锁文件生成仅取得依赖解析元数据，不等于所有依赖 tarball 已下载或可离线安装。

## 交付范围

只改文档、学习站和独立教学项目；没有改 Nova 真实业务代码、Agent Loop、主项目依赖和 CI，没有提交、推送、发包或上传。

主学习包与汇报包分开；另给实训源码包。主包排除 node_modules、dist、临时数据库、目录链接及旧汇报页面／汇报截图。主站重建不依赖独立汇报源。

## 复现

```powershell
node docs/learning-center/tools/build-site.mjs
node docs/learning-center/tools/check-site.mjs
node docs/learning-center/tools/check-reader-dom.mjs
# 项目目录中
pnpm run typecheck
pnpm test
pnpm run verify:evolution
pnpm run build
```

DOM 检查需要实训的 happy-dom 已准备；纯阅读和文件校验不需要该测试依赖。
