# roy.24 maintenance notes

## Scope

This release makes the relay's Plugin Manager description and README English in every UI locale and adds explicit native Codex CLI maintenance controls. It retains the settings UI's existing Chinese and English localization. Existing credential, account-profile and session storage remain unchanged.

The separate connect release fixes current account-model discovery. The WSL plugin's README and both inventory locale descriptions were inspected and were already English, so its code, version and installed files are left unchanged.

## CLI maintenance workflow

The detected runtime version already appeared in the Models tab's small status hint. The Connection tab now provides a dedicated version-management area showing the selected WSL distribution, executable and installed version.

Checking for updates requests public metadata for the official `@openai/codex` package from `https://registry.npmjs.org/@openai/codex/latest`. It is a read/check operation, not permission to install. An unavailable registry or malformed response must be shown as an error rather than an up-to-date result.

A supported upgrade is pinned to the checked stable version and requires a separate user confirmation. The server must revalidate the selected runtime and installation before it mutates anything. Only a proven, writable npm installation of the actual selected executable can be updated automatically. Unsupported or ambiguous installation methods receive guidance instead of a different installation, sudo or a silent fallback.

The updater must not interrupt active relay work, change account files or reroute a running session. It probes the selected executable after installation and reports an explicit outcome. Duplicate, expired or stale-context requests are rejected. Read/check is shared with the agent tool; confirmation and upgrading remain a user-only operation.

## Network and data boundaries

The public registry request does not include account tokens. An explicitly confirmed installation downloads the pinned official npm package into the verified WSL installation. Model/account access remains determined by the native CLI and upstream service.

Installing this plugin, opening its page and checking for an update do not automatically upgrade Codex. No actual CLI upgrade, sign-in, sign-out, model-default change or proxy mutation is performed during development verification.

## Verification limits

The complete relay regression run contained 396 tests: 378 passed, none failed and 18 were explicitly skipped because optional official SDK references were not distributed. This includes 32 new CLI-maintenance tests and one English-description check. The separate connect maintenance run passed all 20 supplied tests; its historical full upstream TypeScript/browser suite is not included.

Regression tests use synthetic subprocess, registry, authentication and configuration responses. They verify routing, guards, results and component behavior without modifying the user's CLI or account. Optional official SDK reference tests may be skipped explicitly.

Package checks, installed-byte verification and live slot inspection are separate from browser visual acceptance. Without browser control, actual light/dark rendering, a real npm upgrade and a live authenticated model request remain unverified. Follow the plugin manager's restart instructions before relying on a new Host/Client module generation.
