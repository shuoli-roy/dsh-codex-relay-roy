# Codex Connect component origin and modification notice

This fork's Codex composer Fast Mode toggle and quota indicator adapt portions of
[`dsh-codex-connect`](https://github.com/franksong2702/dsh-codex-connect)
(release `0.1.0-alpha.4.42`; pinned source commit
[`94e12483cd908b7852c255c51dd668400fb8e205`](https://github.com/franksong2702/dsh-codex-connect/commit/94e12483cd908b7852c255c51dd668400fb8e205)).
The release tag was not available; the commit, not a floating branch or tag,
identifies the inspected original source:

- [`src/client/OpenAICodexFastModeToggle.tsx`](https://github.com/franksong2702/dsh-codex-connect/blob/94e12483cd908b7852c255c51dd668400fb8e205/src/client/OpenAICodexFastModeToggle.tsx)
- [`src/client/OpenAICodexQuotaIndicator.tsx`](https://github.com/franksong2702/dsh-codex-connect/blob/94e12483cd908b7852c255c51dd668400fb8e205/src/client/OpenAICodexQuotaIndicator.tsx)

**Modified-files notice / fork addendum:** The following fork files are
modified adaptations, **not** unmodified Codex Connect components:

- `src/client/connect/OpenAICodexFastModeToggle.tsx`
- `src/client/connect/OpenAICodexQuotaIndicator.tsx`

Their SVG bolt shape, JSX/HTML markup, color and progress-bar presentation, and
tooltip presentation were transplanted or adapted. The original OAuth-status
fetch, Codex Connect store and model-directory integration, provider-specific
eligibility, and package routes were removed or replaced with injected props
from this relay's WSL-native Codex App Server session/service-tier and
rate-limit telemetry. The fork does not reuse the original OAuth login/refresh
implementation as part of these components. Each changed source file must also
carry its own prominent Apache-2.0 modified-file notice.

The original component material is under Apache License 2.0. The **complete,
unaltered** original [`LICENSE`](licenses/codex-connect-LICENSE) (including its
Yan-Zero and Frank Song copyright lines) and
[`NOTICE`](licenses/codex-connect-NOTICE) are retained alongside this addendum.
The original NOTICE credits Frank Song and Yan-Zero and also mentions
`earendil-works/pi` OAuth code and its original `docs/licenses/pi-ai-oauth.txt`
path. That reference is preserved as original NOTICE text, **not** a claim that
this fork's transplanted composer controls ship that OAuth code, its compiled
bundle, or the original pi-ai license document. The installed Codex Connect
compiled bundle may not include all code described in the original NOTICE;
that does not change the original NOTICE reproduced here. This addendum is
informational and does not alter the Apache-2.0 terms or the original notices.
