import { useId, useRef, useState } from 'react'
import type { LimitParams, ReadoutDefinition } from '../data/types'
import { formatReadout } from './format'
import styles from './Readout.module.css'
import { readoutLevel } from './status'
import { StatusIcon } from './StatusIcon'
import { READOUTS, UNITS } from './text'
import { useTicker } from './ticker'

const UPDATE_MS = 100
const NO_LIMITS: readonly LimitParams[] = []

export interface ReadoutProps {
  readonly definition: ReadoutDefinition
  /** The live value in engine units, or undefined if the reactor does not have it. Called often. */
  readonly getValue: () => number | undefined
  /** The limits on this readout. */
  readonly limits?: readonly LimitParams[]
  /** `large` is for the few values that matter most. */
  readonly size?: 'row' | 'large'
}

/**
 * A live value. It writes to the page directly, so a new value never renders React. Press the label
 * for the help text. Screen readers can read the value but are not told about each change: the status
 * banner announces warnings.
 */
export function Readout({ definition, getValue, limits = NO_LIMITS, size = 'row' }: ReadoutProps) {
  const { label, unit, help } = definition
  const helpId = useId()
  const [helpOpen, setHelpOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const valueRef = useRef<HTMLSpanElement>(null)
  const levelRef = useRef<HTMLSpanElement>(null)

  useTicker(() => {
    const root = rootRef.current
    if (!root || !valueRef.current || !levelRef.current) return
    const value = getValue()
    const { text, isNumber } = formatReadout(value, definition)
    const { level, direction } = readoutLevel(value, limits)
    // Writing the same text again would still cost a layout.
    if (valueRef.current.textContent !== text) {
      valueRef.current.textContent = text
      root.dataset.number = String(isNumber)
    }
    if (root.dataset.level === level) return
    root.dataset.level = level
    levelRef.current.textContent = level === 'normal' ? '' : READOUTS.limit[direction][level]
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
      <p id={helpId} hidden={!helpOpen} className={styles.help}>
        {help}
      </p>
    </div>
  )
}
