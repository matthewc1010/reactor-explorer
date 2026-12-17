/** The sheet starts to follow the finger after this many pixels. */
const DRAG_START_PX = 6
/** A press that moves no further than this is a tap. Browsers use about the same distance. */
const TAP_PX = 15
/** The click that belongs to a press comes straight after it. */
const CLICK_WINDOW_MS = 300

export interface SheetGesture {
  down(y: number): void
  /** How far the sheet should follow, in pixels, or null while there is nothing to follow. */
  move(y: number): number | null
  /** The open state after the press, or null if no press was in progress. */
  up(y: number, timeMs: number, open: boolean): boolean | null
  cancel(): void
  /** Whether a click should toggle the sheet. */
  acceptsClick(timeMs: number, fromKeyboard: boolean): boolean
}

/**
 * Taps and drags on the sheet header. A tap toggles the sheet, and a drag moves it the way it went. A
 * drag that comes back to its start changes nothing.
 *
 * The sheet acts when the finger lifts, and not on the click. The browser sends a click after a mouse
 * drag but not after a touch drag, and sends none for a tap soon after a drag. So the click that
 * belongs to a press is ignored, and every other click counts: the keyboard and screen readers.
 */
export function createSheetGesture(): SheetGesture {
  let startY: number | null = null
  let dragging = false
  /** The furthest the press has been from its start. */
  let furthest = 0
  let handledAtMs = -Infinity

  return {
    down(y) {
      startY = y
      dragging = false
      furthest = 0
    },
    move(y) {
      if (startY === null) return null
      furthest = Math.max(furthest, Math.abs(y - startY))
      dragging ||= furthest > DRAG_START_PX
      return dragging ? y - startY : null
    },
    up(y, timeMs, open) {
      if (startY === null) return null
      const distance = y - startY
      startY = null
      handledAtMs = timeMs
      if (Math.abs(distance) > TAP_PX) return distance < 0
      // Out and back again means the user changed their mind.
      return furthest > TAP_PX ? open : !open
    },
    cancel() {
      startY = null
    },
    acceptsClick(timeMs, fromKeyboard) {
      return fromKeyboard || timeMs - handledAtMs > CLICK_WINDOW_MS
    },
  }
}
