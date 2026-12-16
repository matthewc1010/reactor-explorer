import type { PointerEvent, ReactNode } from 'react'
import { useId, useRef } from 'react'
import styles from './SidePanel.module.css'

interface SidePanelProps {
  readonly title: string
  /** Only matters on phones. On desktop the panel is always open. */
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly children: ReactNode
}

/** Movement in pixels before a press counts as a drag, and before a drag opens or closes the sheet. */
const DRAG_START_PX = 6
const DRAG_COMMIT_PX = 32

/** A panel beside the canvas on desktop, and a bottom sheet on phones. Tap or drag the sheet's header. */
export function SidePanel({ title, open, onOpenChange, children }: SidePanelProps) {
  const bodyId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const startY = useRef<number | null>(null)
  const dragged = useRef(false)

  const move = (event: PointerEvent) => {
    if (startY.current === null) return
    const distance = event.clientY - startY.current
    if (Math.abs(distance) > DRAG_START_PX) dragged.current = true
    if (!dragged.current) return
    panelRef.current?.setAttribute('data-dragging', '')
    panelRef.current?.style.setProperty('--drag', `${distance}px`)
  }

  const endDrag = () => {
    startY.current = null
    panelRef.current?.removeAttribute('data-dragging')
    panelRef.current?.style.removeProperty('--drag')
  }

  return (
    <aside
      ref={panelRef}
      aria-label={title}
      className={styles.panel}
      data-open={open}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onOpenChange(false)
      }}
    >
      <h2 className={styles.title}>{title}</h2>
      <h2 className={styles.sheetTitle}>
        <button
          type="button"
          className={styles.sheetButton}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => {
            // A drag also ends in a click. It has already done its work.
            if (!dragged.current) onOpenChange(!open)
            dragged.current = false
          }}
          onPointerDown={(event) => {
            startY.current = event.clientY
            dragged.current = false
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={move}
          onPointerUp={(event) => {
            const distance = event.clientY - (startY.current ?? event.clientY)
            endDrag()
            if (Math.abs(distance) > DRAG_COMMIT_PX) onOpenChange(distance < 0)
          }}
          onPointerCancel={endDrag}
        >
          {title}
          <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.chevron}>
            <path d="M2.5 7.5 6 4l3.5 3.5" />
          </svg>
        </button>
      </h2>
      <div id={bodyId} className={styles.body}>
        {children}
      </div>
    </aside>
  )
}
