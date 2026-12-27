# CLI 使用手册

全局选项：`--config`、`--hub`、`--json`、`--quiet`、`--no-color`、`--non-interactive`、`--lang`、`--verbose`、`--debug`、`--yes`。CI 应同时使用 `--non-interactive --json --no-color`。

开放 Hub 首次使用：

```bash
harness hub add default https://harness.example.corp/api/v1
harness hub use default
harness init --role frontend --runtime deepseek-harness --mode isolated --yes
harness doctor --deep --json
```

目标内网启用认证后，改用 `harness hub add default <url> --auth-ref NOVA/HUB_TOKEN`，再执行 `harness hub login`。未声明 `authRef` 时 CLI 不会虚构或索要 Token。

常用闭环：`search/info/versions/dependencies/compatibility` 发现；`add/remove/enable/disable/update` 自动生成 Plan 并 Apply，追加 `--dry-run` 仅预览；`history show/rollback` 恢复；`cache verify/prune` 校验 Store；`runtime inspect/export` 排障；新默认 Runtime 输出资源清单，桌面端加载由 super-harness Provider 完成；旧 Runtime 才支持 `launch/exec`。

本地能力必须显式执行 `harness add ./path --type skill|plugin|mcp --allow-untrusted --yes`。目录会复制进不可变 Store，后续离线运行不依赖原路径。`npm:` 和 `git:` 定位符仍需先由可信 Hub 同步。

退出码：`0` 成功，`2` 配置，`3` 网络，`4` 鉴权/权限，`5` 兼容性，`6` Plan 冲突，`9` Doctor 非健康；其他失败为 `1`。
