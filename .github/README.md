# DSH-Codex Relay · 0.4.0

在 DSH Desktop 中从 WSL 使用 Linux Codex CLI；保留账户配置、模型、网络与连接设置、会话导入和原生结构化提问卡片。

作者：`shuoli-roy`。本版在 DSH Desktop **0.4.0-rc.2** 上验证。保留 NOTICE、PROVENANCE 与 README 中的上游及第三方署名。

## 安装（支持一键更新）

在运行 DSH 的 Windows 上安装 Git。打开左侧 **Plugins → Add plugin**，粘贴下面整行，安装并启用：

```text
git+https://github.com/shuoli-roy/dsh-codex-relay.git#398b05426769edb8011807c43e7ce4c41097e97d
```

打开 DSH 左侧 **Plugins → DSH-Codex Relay** 即可进入插件设置页；高级调试在同一页的设置下方。新建会话时，预设菜单显示 **DSH-Codex relay**（小写 r），插件正式名称仍是 **DSH-Codex Relay**。

这个地址固定到完整 40 位提交；只有这种安装方式会在插件页显示可用的更新按钮。请不要把它换成 `#v0.4.0`、`#main` 或 `.tgz` 链接。

## 手动安装（需要手动更新）

从 [Release v0.4.0](https://github.com/shuoli-roy/dsh-codex-relay/releases/tag/v0.4.0) 下载 `dsh-codex-relay-0.4.0.tgz` 并核对 SHA-256，再在 **Plugins → Add plugin** 选择本地包安装。不要下载 GitHub 自动生成的 Source code 压缩包。以 `.tgz` 安装的副本不会启用一键更新，请在后续版本中重复手动替换。

安装包 SHA-256：

```text
50da65d0cea24b51f92e340d3f48f112dcdabdb7d2b2ddd5893dcf38eca8746d  dsh-codex-relay-0.4.0.tgz
```

## 本版改动

- 插件身份与安装标识改为 `dsh-codex-relay`，版本 `0.4.0`，作者 `shuoli-roy`；`relay-codex` 预设 id、行 id 和既有配置/会话数据保持不变。
- preset 菜单统一显示 `DSH-Codex relay`；正式插件标题仍为 `DSH-Codex Relay`。
- 设置页迁入左上角 **Plugins** 入口（移除旧 Settings → 插件设置入口），高级调试保留在 Relay 插件页内。
- 插件页提供更新检查与一键更新：基于公开 GitHub 标签解析最新版本，调用 DSH 原生 Git 更新流程，失败时由 DSH 保留或恢复旧版。
- 保留 roy.40 的原生提问分页/去重、推荐选项、撤回与异步回答修复；不改变凭据、会话历史或 Relay 内部持久化键。
- 新增 DSH 支持的 8 种语言说明（de/en/es/fr/ja/pt/ru/zh）及本地化详情文档。

## 从旧版本迁移

- 旧包名是 `dsh-codex-relay-roy`。**请先结束相关任务并备份 profile，再在 Plugins 中移除旧包，之后安装本版**，不要在同一个 profile 同时启用新旧包。
- 旧包移除不会删除登录凭据和会话历史；若你保存过 profile 级覆盖，覆盖行 `relay-codex-host`的 `name:` 断言需要从 `dsh-codex-relay-roy` 改成 `dsh-codex-relay`（行 id 本身不变），否则 DSH 会跳过该覆盖。保留更改前请先备份 `cordis.patch.yml`。
- 以后发布新版本时，确认当前副本是从完整 commit 的 Git 地址安装的，即可在插件页直接点更新。DSH 会暂停该插件、移除旧副本并安装目标 commit；安装失败时会恢复旧版，必要时重启 DSH。
- 如果当前副本来自 `.tgz` 下载，页面会提示手动更新：从 Releases 下载对应的新 `.tgz`，在 Plugins 中卸载/替换后重新安装。请勿用分支名、标签名或 Source code 压缩包代替固定提交地址。

## 多语言说明

[English](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.md) · [中文](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.zh.md) · [日本語](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.ja.md) · [Deutsch](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.de.md) · [Español](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.es.md) · [Français](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.fr.md) · [Português](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.pt.md) · [Русский](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/docs/DETAIL.ru.md)

完整说明见 [README](https://github.com/shuoli-roy/dsh-codex-relay/blob/v0.4.0/README.md)。问题与来源请以仓库内 `NOTICE`、`LICENSE`、`README` 和各语言详情文档为准。
