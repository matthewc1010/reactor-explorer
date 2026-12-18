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

/** Space kept between the open list and the top of the stage, in pixels. */
const LIST_MARGIN_PX = 16
/** The tallest that the list grows, in pixels, however much room there is. */
const LIST_TALLEST_PX = 420

/** Lists every labelled part, so that each one can be reached without a pointer. */
export function PartsMenu({ labels, frame }: PartsMenuProps) {
  const { parts, focused } = useSyncExternalStore(labels.subscribe, labels.getState)
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()

  // The list opens upwards from the button. Fit it into the stage above the button.
  useLayoutEffect(() => {
    const stage = frame.current
    const button = toggle.current
    if (!open || !stage || !list.current || !button) return
    const room = button.getBoundingClientRect().top - stage.getBoundingClientRect().top
    const fits = Math.min(LIST_TALLEST_PX, room - LIST_MARGIN_PX - 8)
    list.current.style.maxHeight = `${Math.max(120, fits)}px`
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
