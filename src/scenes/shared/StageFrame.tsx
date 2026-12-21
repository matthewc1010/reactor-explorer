import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { CameraHandle } from './CameraRig'
import styles from './Stage.module.css'
import { dragOwner, type DragOwner } from './drag'
import type { StageLabels } from './labelContext'
import { LabelLayer, PartsMenu } from './LabelLayer'
import type { LabelView } from './labelView'
import { STAGE_TEXT } from './stageText'
import { TagLayer } from './TagLayer'
import type { TagView } from './tagView'
import { wheelFactor, wheelZooms } from './wheel'

const HINT_MS = 1800
const ZOOM_STEP = 1.3

interface StageFrameProps {
  readonly camera: RefObject<CameraHandle | null>
  readonly labels: StageLabels
  readonly labelView: LabelView
  /** Name tags on every part, or null for none. */
  readonly tags: TagView | null
  /** A hidden element for the render numbers, or null for none. */
  readonly stats: RefObject<HTMLOutputElement | null> | null
  readonly children: ReactNode
}

/**
 * Sits around the canvas so that it never traps page scrolling. The wheel and one finger moving up or
 * down belong to the page. Also has buttons for people who do not use a wheel or touch.
 */
export function StageFrame({ camera, labels, labelView, tags, stats, children }: StageFrameProps) {
  const frame = useRef<HTMLDivElement>(null)
  const [hintShown, setHintShown] = useState(false)

  useEffect(() => {
    const element = frame.current
    if (!element) return
    let clickedIn = false
    let hideHint = 0

    // Fingers on the canvas, and who has the drag when there is only one.
    const fingers = new Set<number>()
    let owner: DragOwner = 'undecided'
    let startX = 0
    let startY = 0

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        fingers.add(event.pointerId)
        owner = fingers.size > 1 ? 'model' : 'undecided'
        startX = event.clientX
        startY = event.clientY
        return
      }
      if (event.pointerType !== 'mouse' || !(event.target instanceof HTMLCanvasElement)) return
      clickedIn = true
      setHintShown(false)
    }
    // Runs before the camera library sees the move, and hides it while the page has the drag.
    const onPointerMove = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return
      if (owner === 'undecided') owner = dragOwner(event.clientX - startX, event.clientY - startY)
      if (owner !== 'model') event.stopPropagation()
    }
    const onPointerEnd = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
    }
    const onPointerLeave = () => {
      clickedIn = false
    }
    const onWheel = (event: WheelEvent) => {
      if (wheelZooms(event, clickedIn)) {
        event.preventDefault()
        setHintShown(false)
        camera.current?.zoomBy(wheelFactor(event))
        return
      }
      setHintShown(true)
      window.clearTimeout(hideHint)
      hideHint = window.setTimeout(() => setHintShown(false), HINT_MS)
    }
    // Two fingers belong to the model, whichever way they move.
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault()
    }

    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('pointermove', onPointerMove, { capture: true })
    window.addEventListener('pointerup', onPointerEnd, { capture: true })
    window.addEventListener('pointercancel', onPointerEnd, { capture: true })
    element.addEventListener('wheel', onWheel, { passive: false })
    element.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      window.clearTimeout(hideHint)
      element.removeEventListener('pointerdown', onPointerDown)
      element.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('pointermove', onPointerMove, { capture: true })
      window.removeEventListener('pointerup', onPointerEnd, { capture: true })
      window.removeEventListener('pointercancel', onPointerEnd, { capture: true })
      element.removeEventListener('wheel', onWheel)
      element.removeEventListener('touchmove', onTouchMove)
    }
  }, [camera])

  const toWhole = () => camera.current?.reset()
  const key = navigator.userAgent.includes('Mac') ? 'Cmd' : 'Ctrl'
  return (
    <div ref={frame} className={styles.stage}>
      {children}
      {tags && <TagLayer labels={labels} view={tags} />}
      {stats && (
        <output
          ref={stats}
          className={styles.spoken}
          aria-hidden="true"
          data-testid="render-stats"
        />
      )}
      <LabelLayer labels={labels} view={labelView} onWhole={toWhole} frame={frame} />
      <p className={styles.hint} data-shown={hintShown} aria-hidden="true">
        {STAGE_TEXT.zoomHint.replace('{key}', key)}
      </p>
      <div className={styles.tools}>
        <PartsMenu labels={labels} frame={frame} />
        <div className={styles.buttons}>
          <IconButton
            label={STAGE_TEXT.zoomIn}
            path="M12 5v14M5 12h14"
            onClick={() => camera.current?.zoomBy(1 / ZOOM_STEP)}
          />
          <IconButton
            label={STAGE_TEXT.zoomOut}
            path="M5 12h14"
            onClick={() => camera.current?.zoomBy(ZOOM_STEP)}
          />
          <IconButton
            label={STAGE_TEXT.resetView}
            path="M4 5v5h5M4.6 10a8 8 0 1 1-.5 4"
            onClick={toWhole}
          />
        </div>
      </div>
    </div>
  )
}

interface IconButtonProps {
  readonly label: string
  readonly path: string
  readonly onClick: () => void
}

function IconButton({ label, path, onClick }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  )
}
