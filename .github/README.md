# DSH-Codex Relay · 0.3.0-roy.40

在 DSH Desktop 中使用 WSL2 的 Linux Codex CLI。需准备好 WSL2、Linux Codex CLI 和自己的登录环境。本版在 DSH 0.4.0-rc.2 上验证。

## 直接安装（无需 Git 或 GitHub 登录）

在 **插件 → 添加插件 → 包名或地址** 粘贴：

```text
https://github.com/shuoli-roy/dsh-codex-relay-roy/releases/download/v0.3.0-roy.40/dsh-codex-relay-roy-0.3.0-roy.40.tgz
```

也可在安装了匹配版本 DSH CLI 的 Windows PowerShell 中执行：

```powershell
dsh plugin --profile desktop add 'https://github.com/shuoli-roy/dsh-codex-relay-roy/releases/download/v0.3.0-roy.40/dsh-codex-relay-roy-0.3.0-roy.40.tgz'
```

启用后新建会话，选择 **DSH-Codex Relay**。若已安装旧版，先结束相关任务，按管理器提示更新或移除旧版再安装。若无法直连，可从 [Release](https://github.com/shuoli-roy/dsh-codex-relay-roy/releases/tag/v0.3.0-roy.40) 下载带版本号的 `.tgz` 本地安装，不要选 Source code。

## 相对 roy.38 的更新

- 同步和异步结构化问题均使用 DSH 原生卡片。每页只显示本题，不再把整份问卷重复放到第一题。明确的自由输入题直接显示文本框。
- 修复中英文推荐选项回传、撤回、重复投递及会话隔离。异步回答在任务正常结束后提交时可能开启新的计费回合；送达不确定时不会自动重发。

SHA-256：`26d34b27e72b25394b2235f7e7ec4639fec08c3a614056099a30159b89f32f5f`

[完整使用说明及署名](https://github.com/shuoli-roy/dsh-codex-relay-roy/blob/v0.3.0-roy.40/README.md)
