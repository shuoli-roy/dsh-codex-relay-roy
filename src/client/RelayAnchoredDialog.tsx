import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Follow the rc.5 fixed CSS anchor pattern. The default remains usable in a
// browser without anchor support; the last native try likewise fits the whole
// viewport if neither side of the trigger has enough space. No layout sampling.
const panelPositionCss = `
div[data-roy-relay-anchored-dialog] {
  position: fixed;
  inset: auto 12px 12px;
  margin: 0 auto;
  width: max-content;
  height: fit-content;
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  overflow: auto;
}
@supports (position-anchor: --roy-relay-anchor) and (bottom: anchor(top)) and (position-try-fallbacks: --roy-relay-dialog-window) {
  div[data-roy-relay-anchored-dialog] {
    position-area: none;
    inset: 12px 12px max(12px, calc(anchor(top) + 8px)) max(12px, anchor(left));
    margin: 0;
    place-self: end start;
    position-try-fallbacks: --roy-relay-dialog-window, --roy-relay-dialog-below,
      --roy-relay-dialog-wide-below, --roy-relay-dialog-viewport;
  }
  @position-try --roy-relay-dialog-window {
    left: 12px;
    justify-self: safe end;
  }
  @position-try --roy-relay-dialog-below {
    top: max(12px, calc(anchor(bottom) + 8px));
    bottom: 12px;
    align-self: start;
  }
  @position-try --roy-relay-dialog-wide-below {
    top: max(12px, calc(anchor(bottom) + 8px));
    bottom: 12px;
    left: 12px;
    place-self: start safe end;
  }
  @position-try --roy-relay-dialog-viewport {
    inset: 12px;
    place-self: safe start safe end;
  }
}
`

export function useRelayAnchoredDialog(enabled = true) {
  const [requestedOpen, setOpen] = useState(false)
  const anchorRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const anchorName = `--roy-relay-${panelId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const open = enabled && requestedOpen

  useEffect(() => {
    if (!enabled && requestedOpen) setOpen(false)
  }, [enabled, requestedOpen])

  useEffect(() => {
    const panel = panelRef.current
    if (!open || !panel) return
    const owner = panel.ownerDocument
    const onOutside = (event: PointerEvent) => {
      const path = event.composedPath()
      const anchor = anchorRef.current
      if ((anchor && path.includes(anchor)) || path.includes(panel)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus({ preventScroll: true })
    }
    owner.addEventListener('pointerdown', onOutside, true)
    owner.addEventListener('keydown', onKeyDown)
    panel.focus({ preventScroll: true })
    return () => {
      owner.removeEventListener('pointerdown', onOutside, true)
      owner.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return {
    open,
    anchorProps: { ref: anchorRef, style: { anchorName } as CSSProperties },
    triggerProps: {
      ref: triggerRef,
      'aria-haspopup': 'dialog' as const,
      'aria-expanded': open,
      'aria-controls': open ? panelId : undefined,
      onClick: () => setOpen(value => !value),
    },
    panelProps: { ref: panelRef, id: panelId, style: { positionAnchor: anchorName } as CSSProperties },
  }
}

export function RelayAnchoredPanel({ dialog, label, className, children }: {
  dialog: ReturnType<typeof useRelayAnchoredDialog>
  label: string
  className: string
  children: ReactNode
}) {
  return createPortal(<>
    <style data-roy-relay-anchored-dialog-style="">{panelPositionCss}</style>
    <div {...dialog.panelProps} data-roy-relay-anchored-dialog="" className={className}
      role="dialog" aria-label={label} tabIndex={-1}>{children}</div>
  </>, document.body)
}
