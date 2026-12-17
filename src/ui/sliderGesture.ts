/** A finger that moves this far sideways is moving the slider, and not scrolling the page. */
const SLIDE_PX = 10

export interface SliderOutput {
  /** Show a value in the slider only. Null goes back to the real one. */
  show(value: number | null): void
  /** Change the reactor. */
  send(value: number): void
}

export interface SliderGesture {
  down(pointerId: number, x: number, y: number): void
  move(pointerId: number, x: number, y: number, output: SliderOutput): void
  up(pointerId: number, output: SliderOutput): void
  cancel(pointerId: number, output: SliderOutput): void
  /** The slider has a new value. */
  input(value: number, output: SliderOutput): void
}

/**
 * Keeps a touch that turns into a scroll from changing the reactor. The browser moves a slider as soon
 * as a finger lands on it, before anyone knows what the finger will do. So for touch the value only
 * shows until the finger moves sideways or lifts, and then it is sent. If the browser cancels the touch
 * to scroll, the value is dropped. Mouse and keyboard never call `down`, so they send at once.
 */
export function createSliderGesture(): SliderGesture {
  /** The touch that is still undecided. */
  let touch: { id: number; x: number; y: number; value: number | null } | null = null

  function commit(output: SliderOutput) {
    const value = touch?.value ?? null
    touch = null
    if (value === null) return
    output.send(value)
    output.show(null)
  }

  return {
    down(pointerId, x, y) {
      touch ??= { id: pointerId, x, y, value: null }
    },
    move(pointerId, x, y, output) {
      if (touch?.id !== pointerId) return
      const sideways = Math.abs(x - touch.x)
      if (sideways > SLIDE_PX && sideways > 2 * Math.abs(y - touch.y)) commit(output)
    },
    up(pointerId, output) {
      if (touch?.id === pointerId) commit(output)
    },
    cancel(pointerId, output) {
      if (touch?.id !== pointerId) return
      touch = null
      output.show(null)
    },
    input(value, output) {
      if (!touch) return output.send(value)
      touch.value = value
      output.show(value)
    },
  }
}
