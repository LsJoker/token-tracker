# token-tracker

## 插件安装

在仓库根目录执行：

```bash
node ./.codeX/token-tracker/scripts/install-hook.js
```

脚本会自动完成以下操作：

- 把当前仓库注册为 Codex 本地 marketplace
- 在 `~/.codex/config.toml` 中启用当前插件
- 确保 `~/.codex/config.toml` 中存在 `[features]` 且 `codex_hooks = true`

插件自己的 `Stop` hook 定义在 [.codeX/token-tracker/hooks.json](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/hooks.json:1)，因此正常安装时不需要额外修改全局 `~/.codex/hooks.json`。

安装完成后，重启 Codex CLI。

## 插件卸载

```bash
node ./.codeX/token-tracker/scripts/uninstall-hook.js
```

脚本会执行以下操作：

- 在 `~/.codex/config.toml` 中禁用当前插件
- 清理旧版本插件可能写入到 `~/.codex/hooks.json` 里的遗留 `Stop` hook

注意：这个脚本不会移除 Codex 中登记的 marketplace 源，只是禁用插件并清理旧 hook。

## 相关文件

- Plugin manifest: [.codeX/token-tracker/.codex-plugin/plugin.json](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/.codex-plugin/plugin.json:1)
- Hook definition: [.codeX/token-tracker/hooks.json](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/hooks.json:1)
- Hook implementation: [.codeX/token-tracker/scripts/stop-hook.js](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/scripts/stop-hook.js:1)
- Skill entry: [.codeX/token-tracker/skills/token-tracker/SKILL.md](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/skills/token-tracker/SKILL.md:1)

## 数据存储

[.codeX/token-tracker/storage/usage.json](/Users/zql/Desktop/weimengCode/aippt-frontend-addin/.codeX/token-tracker/storage/usage.json:1)
