import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { AdvancedDebugSource } from './AdvancedDebug.tsx'

/**
 * Native assistant-step/context leaves are the sole owners of message content.
 *
 * A mounted turn-wide replacement is not proof that its host row is visible:
 * native turn folding can hide that row while the replacement's presence still
 * suppresses the official assistant leaf. Do not shadow either leaf, copy its
 * presentation hook, or change the user's global fold policy to work around it.
 *
 * Keep this binding for compatible callers. Activity presentation is installed
 * separately in index.ts and retains the native tool/approval/question paths.
 * Unknown SDK contracts need no inspection or adaptation here: fail open by
 * leaving all native registrations and their injection closures untouched.
 */
export function installProcessPresentation(_ctx: ClientContext, _debug: AdvancedDebugSource): void {
  // Intentionally disabled until a non-owning process summary is supported.
}
