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
  /** The new open state, or null if no press was in progress. */
  up(y: number, timeMs: number, open: boolean): boolean | null
  cancel(): void
  /** Whether a click should toggle the sheet. */
  acceptsClick(timeMs: number, fromKeyboard: boolean): boolean
}

/**
 * Taps and drags on the sheet header. A tap toggles the sheet, and a drag moves it the way it went.
 *
 * The sheet acts when the finger lifts, and not on the click. The browser sends a click after a mouse
 * drag but not after a touch drag, and sends none for a tap soon after a drag. So the click that
 * belongs to a press is ignored, and every other click counts: the keyboard and screen readers.
 */
export function createSheetGesture(): SheetGesture {
  let startY: number | null = null
  let dragging = false
  let handledAtMs = -Infinity

  return {
    down(y) {
      startY = y
      dragging = false
    },
    move(y) {
      if (startY === null) return null
      dragging ||= Math.abs(y - startY) > DRAG_START_PX
      return dragging ? y - startY : null
    },
    up(y, timeMs, open) {
      if (startY === null) return null
      const distance = y - startY
      startY = null
      handledAtMs = timeMs
      return Math.abs(distance) <= TAP_PX ? !open : distance < 0
    },
    cancel() {
      startY = null
    },
    acceptsClick(timeMs, fromKeyboard) {
      return fromKeyboard || timeMs - handledAtMs > CLICK_WINDOW_MS
    },
  }
}
