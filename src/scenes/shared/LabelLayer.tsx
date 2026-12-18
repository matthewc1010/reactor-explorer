import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'
import type { StageLabels } from './labelContext'
import type { LabelView } from './labelView'
import styles from './Stage.module.css'
import { STAGE_TEXT } from './stageText'

interface LabelLayerProps {
  readonly labels: StageLabels
  readonly view: LabelView
  /** Moves the camera back to the whole model. */
  readonly onWhole: () => void
  /** The element around the stage, which page layouts can set inset variables on. */
  readonly frame: RefObject<HTMLDivElement | null>
}

/**
 * The card that names a part, the button back to the whole view, and the words read out to screen
 * reader users. The tracker inside the canvas moves the card.
 */
export function LabelLayer({ labels, view, onWhole, frame }: LabelLayerProps) {
  const state = useSyncExternalStore(labels.subscribe, labels.getState)
  const shownId = state.hovered ?? state.focused
  const shown = shownId === null ? undefined : labels.label(shownId)
  const focused = state.focused === null ? undefined : labels.label(state.focused)
  const { setLayer, setLeader, setDot, setCard } = view

  // Measure the card each time it gets new words, so the tracker can keep it inside the stage.
  useLayoutEffect(() => view.measure(frame.current), [view, frame, shown])
  // The card can wrap differently when the stage changes size.
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(() => view.measure(element))
    observer.observe(element)
    return () => observer.disconnect()
  }, [view, frame])

  // Escape goes back to the whole view, unless something else on the page used it.
  useEffect(() => {
    if (!focused) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea')) {
        return
      }
      onWhole()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focused, onWhole])

  const spoken = focused
    ? STAGE_TEXT.showingPart.replace('{name}', focused.name).replace('{line}', focused.line)
    : state.wasFocused
      ? STAGE_TEXT.showingWhole
      : ''

  return (
    <>
      <div
        ref={setLayer}
        className={styles.labels}
        data-visible="false"
        data-pointing={state.pointing}
      >
        <svg className={styles.leader} aria-hidden="true">
          <line ref={setLeader} />
          <circle ref={setDot} r="4.5" />
        </svg>
        <div
          ref={setCard}
          role="tooltip"
          className={styles.card}
          data-focused={shownId !== null && shownId === state.focused}
        >
          <strong>{shown?.name}</strong>
          <span>{shown?.line}</span>
        </div>
      </div>
      {focused && (
        <button type="button" className={styles.whole} onClick={onWhole}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {STAGE_TEXT.wholeView}
        </button>
      )}
      <p className={styles.spoken} aria-live="polite">
        {spoken}
      </p>
    </>
  )
}

interface PartsMenuProps {
  readonly labels: StageLabels
  /** The stage. The list never reaches past its top, so nothing on the page covers it. */
  readonly frame: RefObject<HTMLDivElement | null>
}

/** Space kept between the open list and the edge of the stage, in pixels. */
const LIST_MARGIN_PX = 16
/** Gap between the list and the Parts button, in pixels. Matches `.partsList` in the CSS. */
const LIST_GAP_PX = 8
/** The tallest that the list grows, in pixels, however much room there is. */
const LIST_TALLEST_PX = 420
/** Widest and narrowest the list is drawn, in pixels. Match `.partsList` in the CSS. */
const LIST_WIDEST_PX = 300
const LIST_NARROWEST_PX = 200
/** Below this much room above the button, the list opens beside it if there is more room there. */
const LIST_SHORTEST_ABOVE_PX = 160

/**
 * Fits the open list into the stage. It opens upwards from the button. On a short stage there is
 * little room above the button, so it opens to the left of it and runs down instead. Either way it
 * is never taller than the room it has, and it scrolls.
 */
function fitList(stage: HTMLElement, button: HTMLElement, list: HTMLElement) {
  const room = stage.getBoundingClientRect()
  const from = button.getBoundingClientRect()
  const above = from.top - room.top - LIST_MARGIN_PX - LIST_GAP_PX
  const beside = room.bottom - from.top - LIST_MARGIN_PX
  const side = above < LIST_SHORTEST_ABOVE_PX && beside > above
  const tall = Math.min(LIST_TALLEST_PX, side ? beside : above)
  list.dataset.side = String(side)
  list.style.maxHeight = `${Math.max(0, Math.floor(tall))}px`
  // Beside the button the list must also fit between the button and the left edge of the stage.
  const wide = Math.max(0, Math.floor(from.left - room.left - LIST_MARGIN_PX - LIST_GAP_PX))
  list.style.maxWidth = side ? `${Math.min(LIST_WIDEST_PX, wide)}px` : ''
  list.style.minWidth = side ? `${Math.min(LIST_NARROWEST_PX, wide)}px` : ''
}

/** Lists every labelled part, so that each one can be reached without a pointer. */
export function PartsMenu({ labels, frame }: PartsMenuProps) {
  const { parts, focused } = useSyncExternalStore(labels.subscribe, labels.getState)
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()

  // Fit the list when it opens, and again when the stage changes size or the screen turns.
  useLayoutEffect(() => {
    const stage = frame.current
    const button = toggle.current
    const element = list.current
    if (!open || !stage || !element || !button) return
    const fit = () => fitList(stage, button, element)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [open, frame])

  // A press anywhere else closes the list.
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return
      setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, { capture: true })
    return () => window.removeEventListener('pointerdown', onDown, { capture: true })
  }, [open])

  if (parts.length === 0) return null
  return (
    <div
      ref={menu}
      className={styles.parts}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        // Closing the list comes before leaving a focused part.
        event.preventDefault()
        setOpen(false)
        toggle.current?.focus()
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={styles.partsToggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6h11M9 12h11M9 18h11" />
          <circle cx="4.5" cy="6" r="1.2" />
          <circle cx="4.5" cy="12" r="1.2" />
          <circle cx="4.5" cy="18" r="1.2" />
        </svg>
        {STAGE_TEXT.parts}
      </button>
      <div ref={list} id={listId} className={styles.partsList} hidden={!open}>
        <p>{STAGE_TEXT.partsHint}</p>
        <ul aria-label={STAGE_TEXT.partsList}>
          {parts.map((part) => (
            <li key={part.id}>
              <button
                type="button"
                aria-pressed={focused === part.id}
                aria-describedby={`${listId}-${part.id}`}
                onClick={() => {
                  labels.focus(part.id)
                  setOpen(false)
                  toggle.current?.focus()
                }}
                onFocus={() => labels.hover(part.id, 'list')}
                onBlur={() => labels.leave(part.id)}
                onPointerEnter={() => labels.hover(part.id, 'list')}
                onPointerLeave={() => labels.leave(part.id)}
              >
                {part.name}
              </button>
              <span id={`${listId}-${part.id}`} className={styles.spoken}>
                {part.line}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
