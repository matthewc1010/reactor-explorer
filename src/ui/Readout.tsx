import { useId, useRef, useState } from 'react'
import type { LimitParams, ReadoutDefinition } from '../data/types'
import styles from './Readout.module.css'
import { trackReadout } from './status'
import { StatusIcon } from './StatusIcon'
import { UNITS } from './text'
import { useTicker } from './ticker'

const UPDATE_MS = 100
const NO_LIMITS: readonly LimitParams[] = []

export interface ReadoutProps {
  readonly definition: ReadoutDefinition
  /** The live value in engine units, or undefined if the reactor does not have it. Called often. */
  readonly getValue: () => number | undefined
  /** The limits on this readout. They must not change unless `definition` changes too. */
  readonly limits?: readonly LimitParams[]
  /** `large` is for the few values that matter most. */
  readonly size?: 'row' | 'large'
  /**
   * A second form of the same value, such as reactivity in dollars, shown small below it. Gets the
   * value in engine units. Called often.
   */
  readonly alternate?: (value: number | undefined) => AlternateText | undefined
}

export interface AlternateText {
  readonly text: string
  /** The same for screen readers, with the unit in words. */
  readonly spoken: string
}

/**
 * A live value. It writes to the page directly, so a new value never renders React. Press the label
 * for the help text. Screen readers can read the value but are not told about each change: the status
 * banner announces warnings.
 */
export function Readout({
  definition,
  getValue,
  limits = NO_LIMITS,
  size = 'row',
  alternate,
}: ReadoutProps) {
  const { label, unit, help } = definition
  const helpId = useId()
  const [helpOpen, setHelpOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const valueRef = useRef<HTMLSpanElement>(null)
  const levelRef = useRef<HTMLSpanElement>(null)
  const alternateRef = useRef<HTMLSpanElement>(null)
  const alternateSpokenRef = useRef<HTMLSpanElement>(null)
  /** Belongs to one definition, so another reactor does not inherit its limits or warnings. */
  const trackerRef = useRef<{
    definition: ReadoutDefinition
    track: ReturnType<typeof trackReadout>
  }>(null)

  useTicker(() => {
    const root = rootRef.current
    if (!root || !valueRef.current || !levelRef.current) return
    if (trackerRef.current?.definition !== definition)
      trackerRef.current = { definition, track: trackReadout(definition, limits) }
    const value = getValue()
    const state = trackerRef.current.track(value, performance.now())
    // Writing the same thing again would still cost a layout.
    if (valueRef.current.textContent !== state.text) valueRef.current.textContent = state.text
    if (alternate && alternateRef.current && alternateSpokenRef.current) {
      const extra = alternate(value)
      const text = extra?.text ?? ''
      const spoken = extra?.spoken ?? ''
      if (alternateRef.current.textContent !== text) alternateRef.current.textContent = text
      if (alternateSpokenRef.current.textContent !== spoken)
        alternateSpokenRef.current.textContent = spoken
    }
    if (levelRef.current.textContent !== state.levelText)
      levelRef.current.textContent = state.levelText
    if (root.dataset.number !== String(state.isNumber)) root.dataset.number = String(state.isNumber)
    if (root.dataset.level !== state.level) root.dataset.level = state.level
  }, UPDATE_MS)

  return (
    <div ref={rootRef} className={styles.readout} data-size={size}>
      <button
        type="button"
        className={styles.label}
        aria-expanded={helpOpen}
        aria-controls={helpId}
        onClick={() => setHelpOpen(!helpOpen)}
      >
        {label}
      </button>
      <span className={styles.level}>
        <StatusIcon level="amber" />
        <StatusIcon level="red" />
        <span ref={levelRef} />
      </span>
      <span className={styles.reading}>
        <span ref={valueRef} className={styles.value} />
        <span className={styles.unit}>
          <span aria-hidden="true">{UNITS[unit].symbol}</span>
          <span className="visually-hidden">{UNITS[unit].spoken}</span>
        </span>
      </span>
      {alternate && (
        <span className={styles.alternate}>
          <span ref={alternateRef} aria-hidden="true" />
          <span ref={alternateSpokenRef} className="visually-hidden" />
        </span>
      )}
      <p id={helpId} hidden={!helpOpen} className={styles.help}>
        {help}
      </p>
    </div>
  )
}
