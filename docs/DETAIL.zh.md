# DSH-Codex Relay — 0.4.0

作者：shuoli-roy · 仓库：https://github.com/shuoli-roy/dsh-codex-relay · 许可证：MIT

DSH-Codex Relay 让你在 DeepSeek Harness 中通过 WSL 运行原生 Linux Codex CLI。插件名为 **DSH-Codex Relay**，Agent presets 中的预设显示为 **DSH-Codex relay**（小写 r）。它是独立维护的插件，并非 DSH 或 OpenAI 官方组件。

## 安装

1. 打开左侧 **Plugins → Add plugin**。
2. 推荐安装固定到完整 40 位提交的 Git 地址：
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<完整40位提交>`
   仓库每个 Release 页面都会提供带实际完整提交 SHA 的地址。
3. 也可以从 **Releases** 下载 `.tgz`，通过同一入口安装。Git 安装的副本可在插件页一键更新；`.tgz` 和 Release 副本需要手动更新。

移除旧的 `dsh-codex-relay-roy`（0.3.0-roy.40）之前，请先结束活动回合和维护任务，并备份 DSH profile。不要同时启用新旧两个包：它们都会注册 Relay 宿主和 `relay-codex` preset。升级不会删除已有账户文件和会话历史。若 profile 覆盖项仍引用旧包名或旧模块名，可能需要按新的 row/module 名修正；请先核对新 README 并备份 profile。这不是经过保证的一键配置迁移。

## 设置与功能

在左侧打开 **Plugins → DSH-Codex Relay**。插件页的 **Settings** 标签包含 **账户（Account）**、**模型（Models）**、**网络（Network）**、**连接（Connection）** 和 **会话导入（Session import）**，其后是 **插件更新（Plugin updates）** 面板和 **Advanced Debug** 区域。`relay-codex-host` 行的 **Configure** 也会直接打开同一 Relay 页面。不再使用原来的“设置 → 插件设置”入口。

在这里管理隔离的 Codex 账户配置与登录；获取原生 CLI 的模型并选择模型、推理档位和服务档位；查看并显式保存受支持的代理设置；检查 Linux 运行时并维护 CLI；以及扫描、审查并显式导入工作区中的 Codex 会话。仅打开设置或“会话导入”不会自动扫描或导入。

Relay 还提供工作台（任务、文件审阅、受保护的 Undo 和活动）、图片与文档交付、原生问题卡等能力。图片通过 DSH 的附件存储与图库显示。部分旧控件仍依赖 Host UI 内部实现，因此本版本不声称已消除全部跨版本界面风险。

新建会话时，在 Agent presets 中选择 **DSH-Codex relay**。正式插件名仍为 **DSH-Codex Relay**。统计信息中该预设可能显示为 `Dsh-Codex Relay (relay-codex)`。

## 更新

插件页会读取本仓库的 GitHub 标签，显示当前版本和最新发布；点击 **重新检查** 刷新。存在较新发布且 DSH 确认当前副本来自预期 Git 仓库时，会出现 **更新到 vX** 按钮。DSH 原生插件管理器会短暂停用插件、移除旧副本、安装固定到该提交的 Git 源，并在安装失败时恢复旧版本。某些情况需要重启 DSH；请按页面提示操作，并等待活动任务结束。

检查结果会缓存约一小时。网络或 GitHub API 速率限制导致失败时，页面会给出提示，并保留 Release 下载入口；检查失败并不代表已安装版本最新。`.tgz` 和 Release 副本会显示手动更新说明：从 **Releases** 下载新包，并通过 DSH 插件管理器替换。不要手改 profile，也不要手动删除已安装模块。

## 问答、异步回答与计费

- 关闭或跳过问题卡从不授予权限。敏感的 RPC 提示以及密钥、授权类问题不得填入通用问题卡；会话级权限请求仍使用 DSH 的审批服务。
- 同步 Codex 问题会等待对应的 RPC 响应。异步卡片可在原生任务继续运行时回答。若回合已经完成，提交的答案会在卡片结算后合并为一条普通 DSH 后续消息，可能开始新的计费回合。超时或未确认的发送不会自动重试；重发前请先检查会话。
- 活动中的异步卡片在完成后 15 分钟失效，并会在新回合、绑定/账户/连接变化、取消或卸载时失效。重新打开历史记录不会重新提交答案。

## 安全与账户说明

- 仅使用可信的 WSL 环境、Linux Codex CLI 和本地软件。包布局检查不是密码学证明。
- 可选的 OpenAI API 配置与 ChatGPT 订阅分开计费，不显示 ChatGPT 额度或余额。密钥只在“账户”页的掩码输入框中输入。所选官方 CLI 会以明文将其保存在专用私有 profile 的 `auth.json` 中；Relay 不另设凭据存储。不要为该 profile 使用默认或共享的 `CODEX_HOME`。
- **显示完整密钥** 是专用 API profile 下的独立显式操作，需要本地所有者身份。它会在隐藏、失焦、切换标签、关闭设置、切换 profile 或 30 秒后自动清除。显示期间避免共享屏幕，也不要把密钥粘贴到聊天或日志。
- 切换账户或模式、刷新状态、获取模型或停用 Relay 不会退出登录，也不会删除账户文件和会话历史。安装 Relay 不会登录、更改默认模型或升级 CLI。CLI 维护需要单独确认并保持运行时空闲；不受支持或自定义的安装需手动更新。
- 回合完成后提交的异步回答可能产生新的计费回合。不要在任何回答中填写密钥。

## 署名

上游为 yangbobo2021 与 Relay contributors 的 relay-dsh-plugin-codex v0.2.4（MIT，Copyright (c) 2026 yangbobo2021 and Relay contributors）；基线为用户提供的 dsh-codex-native-wsl 0.3.0-wsl.2。网络设置交互与探测分类参考 DSH-Codex Connect（Frank Song，Apache-2.0）；更新状态分类与版本比较思路改编自 DS Harness Remote 0.7.0（MIT，Copyright (c) liguobao）。MIT 许可证、NOTICE、PROVENANCE、docs/licenses 与组件来源说明均保留。作者：shuoli-roy。
