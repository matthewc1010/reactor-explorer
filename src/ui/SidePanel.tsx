import type { PointerEvent, ReactNode } from 'react'
import { useId, useRef } from 'react'
import styles from './SidePanel.module.css'
import { createSheetGesture, type SheetGesture } from './sheetGesture'

interface SidePanelProps {
  readonly title: string
  /** Only matters on phones. On desktop the panel is always open. */
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** Stays in view when the sheet is closed. Meant for the SCRAM button. */
  readonly action?: ReactNode
  readonly children: ReactNode
}

/** A panel beside the canvas on desktop, and a bottom sheet on phones. Tap or drag the sheet's header. */
export function SidePanel({ title, open, onOpenChange, action, children }: SidePanelProps) {
  const bodyId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const gestureRef = useRef<SheetGesture>(null)
  gestureRef.current ??= createSheetGesture()

  /** Moves the sheet with the finger. Null lets it settle at its open or closed position. */
  const follow = (distance: number | null) => {
    panelRef.current?.toggleAttribute('data-dragging', distance !== null)
    panelRef.current?.style.setProperty('--drag', `${distance ?? 0}px`)
  }

  return (
    <aside
      ref={panelRef}
      aria-label={title}
      className={`glass ${styles.panel}`}
      data-open={open}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return
        onOpenChange(false)
        // The focused control is about to be hidden. On desktop the button is hidden and this does nothing.
        buttonRef.current?.focus()
      }}
    >
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <h2 className={styles.sheetTitle}>
          <button
            ref={buttonRef}
            type="button"
            className={styles.sheetButton}
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={(event) => {
              const fromKeyboard = event.detail === 0
              if (gestureRef.current!.acceptsClick(event.timeStamp, fromKeyboard))
                onOpenChange(!open)
            }}
            onPointerDown={(event) => {
              if (!isMainPointer(event)) return
              gestureRef.current!.down(event.clientY)
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              if (!event.isPrimary) return
              const distance = gestureRef.current!.move(event.clientY)
              if (distance !== null) follow(distance)
            }}
            onPointerUp={(event) => {
              if (!event.isPrimary) return
              const next = gestureRef.current!.up(event.clientY, event.timeStamp, open)
              follow(null)
              if (next !== null) onOpenChange(next)
            }}
            onPointerCancel={(event) => {
              if (!event.isPrimary) return
              gestureRef.current!.cancel()
              follow(null)
            }}
          >
            {title}
            <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.chevron}>
              <path d="M2.5 7.5 6 4l3.5 3.5" />
            </svg>
          </button>
        </h2>
        {action && <div className={styles.action}>{action}</div>}
      </div>
      <div id={bodyId} className={styles.body}>
        {children}
      </div>
    </aside>
  )
}

/** The first finger, or the main mouse button. */
function isMainPointer(event: PointerEvent): boolean {
  return event.isPrimary && event.button === 0
}
