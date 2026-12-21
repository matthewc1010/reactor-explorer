import type { PartLabel } from './labels'

/** What the label layer shows. A new object every time something changes, so React can compare it. */
export interface LabelState {
  /** Every labelled part on the stage, in the order that they were added. */
  readonly parts: readonly PartLabel[]
  /** The part under the pointer, or the one picked in the list. */
  readonly hovered: string | null
  /** True when the pointer is on the hovered part, and not a button in the list. */
  readonly pointing: boolean
  /** The part that the camera is focused on. */
  readonly focused: string | null
  /** True once any part has been focused, so that going back to the whole view can be announced. */
  readonly wasFocused: boolean
}

/**
 * Keeps track of the labelled parts on one stage, which one is hovered and which one is focused. The
 * scene writes to it, and the label layer and the camera read it. `T` is whatever a part needs to be
 * found in 3D.
 */
export interface LabelStore<T> {
  readonly getState: () => LabelState
  readonly subscribe: (onChange: () => void) => () => void
  add(label: PartLabel, target: T): void
  remove(id: string): void
  target(id: string): T | undefined
  label(id: string): PartLabel | undefined
  /** Ignored for 'pointer' while pointer hovering is turned off. */
  hover(id: string, from?: 'pointer' | 'list'): void
  /** Turns cards for the part under the pointer on or off. The list and focus still show cards. */
  setPointerHover(enabled: boolean): void
  /** Clears the hover, but only if it is still on this part. */
  leave(id: string): void
  focus(id: string | null): void
  /** The part to show a card for: the hovered one, or else the focused one. */
  shown(): string | null
}

export function createLabelStore<T>(): LabelStore<T> {
  const targets = new Map<string, T>()
  const labels = new Map<string, PartLabel>()
  const listeners = new Set<() => void>()
  let pointerHover = true
  let state: LabelState = {
    parts: [],
    hovered: null,
    pointing: false,
    focused: null,
    wasFocused: false,
  }

  const set = (next: Partial<LabelState>) => {
    const changed = (Object.keys(next) as (keyof LabelState)[]).some(
      (key) => next[key] !== state[key],
    )
    if (!changed) return
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  return {
    getState: () => state,
    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    add(label, target) {
      if (labels.has(label.id) && import.meta.env.DEV) {
        console.warn(`Two parts on one stage have the label id "${label.id}"`)
      }
      targets.set(label.id, target)
      labels.set(label.id, label)
      set({ parts: [...labels.values()] })
    },
    remove(id) {
      targets.delete(id)
      labels.delete(id)
      set({
        parts: [...labels.values()],
        hovered: state.hovered === id ? null : state.hovered,
        pointing: state.hovered === id ? false : state.pointing,
        focused: state.focused === id ? null : state.focused,
      })
    },
    target: (id) => targets.get(id),
    label: (id) => labels.get(id),
    hover(id, from = 'pointer') {
      if (from === 'pointer' && !pointerHover) return
      if (labels.has(id)) set({ hovered: id, pointing: from === 'pointer' })
    },
    setPointerHover(enabled) {
      pointerHover = enabled
      if (!enabled && state.pointing) set({ hovered: null, pointing: false })
    },
    leave(id) {
      if (state.hovered === id) set({ hovered: null, pointing: false })
    },
    focus(id) {
      const focused = id !== null && labels.has(id) ? id : null
      set({ focused, wasFocused: state.wasFocused || focused !== null })
    },
    shown: () => state.hovered ?? state.focused,
  }
}
