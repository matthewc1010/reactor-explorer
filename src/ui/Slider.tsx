import type { CSSProperties } from 'react'
import { useId, useRef, useState } from 'react'
import type { DisplayUnit } from '../data/types'
import { formatNumber, stepDecimals } from './format'
import { nowMark } from './nowMark'
import styles from './Slider.module.css'
import { type SliderGesture, createSliderGesture } from './sliderGesture'
import { CONTROLS, UNITS } from './text'
import { useTicker } from './ticker'

const UPDATE_MS = 100

interface SliderProps {
  readonly label: string
  readonly help: string
  readonly unit?: DisplayUnit
  readonly min: number
  readonly max: number
  readonly step: number
  /** The normal setting. A small mark on the track shows it. */
  readonly defaultValue: number
  readonly value: number
  /** Not called for a touch that turns into a scroll. */
  readonly onChange: (value: number) => void
  /**
   * Where the real thing is now, in display units. Rods and boron take time to reach the slider. A
   * second mark and a small number show it until it arrives. Called often.
   */
  readonly getActual?: () => number | undefined
  readonly disabled?: boolean
}

/**
 * A slider in display units. It is a native range input, so mouse, touch and keyboard all work. It
 * takes every field of a `VisualControl`. For a `SliderControl`, use `ControlSlider`.
 */
export function Slider({
  label,
  help,
  unit,
  min,
  max,
  step,
  defaultValue,
  value,
  onChange,
  getActual,
  disabled = false,
}: SliderProps) {
  const id = useId()
  const decimals = stepDecimals(step)
  /** Where a finger holds the slider before it is clear that it is not a scroll. */
  const [held, setHeld] = useState<number | null>(null)
  const shown = held ?? value
  const text = formatNumber(shown, decimals)
  const defaultText = formatNumber(defaultValue, decimals)
  const position = (of: number) => Math.min(1, Math.max(0, (of - min) / (max - min)))
  const rootRef = useRef<HTMLDivElement>(null)
  const actualRef = useRef<HTMLSpanElement>(null)
  const gestureRef = useRef<SliderGesture>(null)
  gestureRef.current ??= createSliderGesture()
  const output = { show: setHeld, send: onChange }

  useTicker(() => {
    const root = rootRef.current
    if (!root || !actualRef.current) return
    const actual = getActual?.()
    const mark = nowMark(actual, value, step, decimals)
    root.toggleAttribute('data-moving', mark !== null)
    const actualText = mark ?? ''
    if (actualRef.current.textContent !== actualText) actualRef.current.textContent = actualText
    if (mark !== null && actual !== undefined) {
      root.style.setProperty('--actual', String(position(actual)))
    }
  }, UPDATE_MS)

  return (
    <div
      ref={rootRef}
      className={styles.slider}
      data-disabled={disabled}
      style={{ '--value': position(shown), '--normal': position(defaultValue) } as CSSProperties}
    >
      <label htmlFor={id} className={styles.label}>
        {label}
        {unit && <span className="visually-hidden">{CONTROLS.inUnit(UNITS[unit].spoken)}</span>}
      </label>
      <span ref={actualRef} className={styles.actual} />
      <span aria-hidden="true" className={styles.value}>
        {text}
        {unit && <span className={styles.unit}>{UNITS[unit].symbol}</span>}
      </span>
      <div className={styles.control}>
        <input
          id={id}
          type="range"
          className={styles.input}
          min={min}
          max={max}
          step={step}
          value={shown}
          disabled={disabled}
          aria-valuetext={unit ? `${text} ${UNITS[unit].spoken}` : text}
          aria-describedby={`${id}-help`}
          onChange={(event) => gestureRef.current!.input(event.currentTarget.valueAsNumber, output)}
          onPointerDown={({ pointerType, pointerId, clientX, clientY }) => {
            if (pointerType !== 'mouse') gestureRef.current!.down(pointerId, clientX, clientY)
          }}
          onPointerMove={({ pointerId, clientX, clientY }) =>
            gestureRef.current!.move(pointerId, clientX, clientY, output)
          }
          onPointerUp={({ pointerId }) => gestureRef.current!.up(pointerId, output)}
          onPointerCancel={({ pointerId }) => gestureRef.current!.cancel(pointerId, output)}
        />
      </div>
      <p id={`${id}-help`} className={styles.help}>
        {help}
        <span className="visually-hidden">
          {' '}
          {CONTROLS.normalSetting} {defaultText} {unit && UNITS[unit].spoken}
        </span>
      </p>
    </div>
  )
}
