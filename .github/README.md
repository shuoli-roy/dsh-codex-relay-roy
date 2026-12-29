# DSH-Codex Relay · 0.3.0-roy.38

修复 DSH 0.4 桌面端的账户状态、模式切换等请求被误拒绝的问题。需要 WSL 和 Linux Codex CLI。启用 UI Enhancement 时从 **设置 → 插件设置** 进入。

### 从私有 GitHub 仓库安装

适用于 DSH Desktop 0.4.0-rc.1。在 **插件 → 添加插件 → 包名或地址** 粘贴下面一行，安装后确认启用。

```text
git+https://github.com/shuoli-roy/dsh-codex-relay-roy.git#v0.3.0-roy.38
```

需在运行 DSH 的 Windows 账户下预先配置有读取权限的 Git 凭据。不要在地址中填写令牌。优先使用[对应 Release](https://github.com/shuoli-roy/dsh-codex-relay-roy/releases/tag/v0.3.0-roy.38) 中固定到完整提交号的地址。升级前请结束涉及此插件的任务并保留旧包；若 DSH 提示已安装，先在插件管理器卸载同名包再安装新版，按提示决定是否重启。

**离线备份**：登录 GitHub 后从该 Release 下载 `dsh-codex-relay-roy-0.3.0-roy.38.tgz`，核对 SHA-256 后用插件管理器安装本地文件。不要选择 GitHub 自动生成的 Source code，也不要把私有附件的临时下载链接当作永久安装地址。

```text
c571b581210bc16ad228229c0b5cf77dcf5379db8151f4518899180fdc297700
```

仓库根目录是可安装的预构建插件，保留包内原有说明及署名。详见[使用说明](https://github.com/shuoli-roy/dsh-codex-relay-roy/blob/v0.3.0-roy.38/README.md)。
