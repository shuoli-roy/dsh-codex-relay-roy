# DSH-Codex Relay — 0.4.0

Author: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-codex-relay · License: MIT

DSH-Codex Relay runs the native Linux Codex CLI in WSL from DeepSeek Harness. The plugin is named **DSH-Codex Relay**; the agent preset is listed as **DSH-Codex relay** (lowercase r). It is an independently maintained plugin, not an official DSH or OpenAI component.

## Installation

1. Open the left sidebar **Plugins → Add plugin**.
2. Recommended: add the Git address pinned to a full 40-character commit:
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<完整40位提交>`
   Each release page in the repository provides the address with its actual full commit SHA.
3. Or download the `.tgz` from **Releases** and add it through the same entry. Git copies support one-click updates from the plugin page; `.tgz` and Release copies must be updated manually.

Before removing the old `dsh-codex-relay-roy` (0.3.0-roy.40) package, finish active turns and maintenance jobs and back up your DSH profile. Do not enable the old and new packages at the same time: both register the relay host and the `relay-codex` preset. Existing account files and session history are not removed by this upgrade. Profile overrides that reference the old package or module name may still need correcting for the new row and module names; review them and back up the profile first. This is not a guaranteed one-click configuration migration.

## Settings and features

Open **Plugins → DSH-Codex Relay** in the left sidebar. The plugin page's **Settings** tab contains **Account**, **Models**, **Network**, **Connection** and **Session import**, followed by the **Plugin updates** panel and the **Advanced Debug** section. The **Configure** action on the `relay-codex-host` row opens the same Relay page. The former Settings → plugin settings entry is no longer used.

Manage isolated Codex account profiles and sign-in; fetch the native CLI's models and choose model, effort and service tier; inspect and explicitly save supported proxy settings; check the Linux runtime and maintain the CLI; and scan a workspace, review and explicitly import Codex threads. Opening settings or Session import does not scan or import anything by itself.

Relay also provides the workbench (Tasks, file review, guarded Undo and activity), picture and document deliveries, and native question cards. Pictures use DSH's attachment store and gallery. Some legacy controls still depend on Host UI internals, so this release does not claim to remove every cross-version interface risk.

For a new session, choose the **DSH-Codex relay** agent preset. The plugin name remains **DSH-Codex Relay**. Statistics can label the preset `Dsh-Codex Relay (relay-codex)`.

## Updates

The plugin page reads this repository's GitHub tags and shows the current version and latest release. Use **Check again** to refresh. When a newer release exists and DSH reports that this copy came from the expected Git repository, **Update to vX** appears. DSH's native plugin manager briefly disables the plugin, removes the old copy, installs the commit-pinned Git spec and restores the previous version if installation fails. Some cases require restarting DSH; follow the page's restart prompt and wait until active work has finished.

Check results are cached for about an hour. Network or GitHub API rate-limit failures show a message and keep the Release downloads available; a failed check does not prove that the installed version is current. For `.tgz` and Release copies the page explains that updating is manual: download the new archive from **Releases** and replace the bundle through DSH's plugin manager. Do not hand-edit the profile or delete installed modules.

## Questions, async answers and billing

- Closing or skipping a question card never grants permission. Sensitive RPC prompts and secret or authorization challenges must not be entered in the general question card; session-scoped permission requests still use DSH's approval service.
- A synchronous Codex question waits for its matching RPC response. An async card can be answered while native work continues. If the turn has already completed, submitted answers are combined into one ordinary DSH follow-up after the cards settle, which may start a new billable turn. Timed-out or unconfirmed sends are not retried automatically; check the session before resending.
- A live async card expires 15 minutes after completion, on a new turn, on a binding, account or connection change, on cancellation or on teardown. Reopening history never resubmits an answer.

## Security and account notes

- Use only a trusted WSL environment, Linux Codex CLI and local software. Package layout checks are not cryptographic attestation.
- The optional OpenAI API profile is billed independently of a ChatGPT subscription and shows no ChatGPT quota or balance. Enter the key only in the masked Account field. The selected official CLI stores it in plain text in the dedicated private profile's `auth.json`; Relay keeps no second credential store. Never use a default or shared `CODEX_HOME` for this profile.
- **Show full key** is a separate, explicit owner action for the dedicated API profile. It clears on Hide, focus loss, tab change, closing settings, a profile change or after 30 seconds. Avoid screen sharing while it is visible, and never paste keys into chat or logs.
- Switching accounts or modes, refreshing status, fetching models or disabling Relay does not sign you out or delete account files and history. Installing Relay does not sign in, change the default model or upgrade the CLI. CLI maintenance requires separate confirmation and an idle runtime; unsupported or custom installations need a manual update.
- An async reply submitted after turn completion may be billed as a new turn. Do not enter secrets in any answer.

## Attribution

Upstream relay-dsh-plugin-codex v0.2.4 by yangbobo2021 and Relay contributors (MIT, Copyright (c) 2026 yangbobo2021 and Relay contributors); baseline dsh-codex-native-wsl 0.3.0-wsl.2 supplied by the user. Network settings interaction and probe classifications are informed by DSH-Codex Connect (Frank Song, Apache-2.0); update-state classification and version comparison are adapted from DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). The MIT license, NOTICE, PROVENANCE, docs/licenses and component-origin notices are retained. Author: shuoli-roy.
