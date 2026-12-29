# roy.23 maintenance history

This document records the previous relay-only maintenance release. It is historical, not a description of the new CLI-maintenance API in roy.24.

## Behavior fixes

Account saving stopped inferring success from the presence of an equal profile. The controller returns the result of the actual request, distinguishing validation, duplicates, the profile limit and a rejected write. Failed saves retain the draft. Request-generation and unmount guards prevent late results from replacing a newer edit.

The login panel resumes the first status read when a previously hidden document becomes visible, as well as observing an unfinished login. It reuses the existing single-flight guard. Unmounting stops Client observation without cancelling the Host's sign-in flow.

The six active legacy stylesheets became React-owned style nodes. Module evaluation no longer appends styles to the head, and one instance cannot remove another instance's styles. Existing class names and Host compatibility behavior were retained.

## Package cleanup

The unused `CodexContextPortal`, four old settings stylesheets, one-time UI/version scripts and old direct-profile migration/install scripts were removed from the current package. Their historical copies were archived separately. Required class maps, licenses, component attribution, source, remaining tests and Host source maps were retained. The pure upgrade-plan module remains for identity/compatibility tests and does not write the profile.

Historical extraction entries remain in `PROVENANCE.json` for attribution; they are not a current file inventory.

## Installation and validation history

The relay installation source was migrated from a problematic UNC source to a stable Windows archive through DSH Plugin Manager. Connect, WSL, other dependency declarations and the profile patch were verified unchanged for that release.

The roy.23 regression run contained 363 tests: 345 passed, none failed and 18 were skipped because optional official SDK references were not distributed. There were 59 new tests for account saving, background login and stylesheet ownership. Three obsolete migration-only tests were archived with their tools, not counted as current feature coverage.

Tests used synthetic configuration and account responses. No real sign-in, proxy change, model request or browser screenshot acceptance was claimed. Installed resources and a registered slot do not prove which module generation an already-open browser is rendering.
