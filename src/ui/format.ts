import type { DisplayUnit, ReadoutDefinition } from '../data/types'
import { toDisplay } from '../data/units'
import { READOUTS } from './text'

/** Slower than this, the power change is too small to see, and the digits would only flicker. */
const STEADY_PERIOD_S = 10_000

const MINUS = '−'

/** A number with a fixed count of decimals and a true minus sign. Never shows "-0". */
export function formatNumber(value: number, decimals: number): string {
  const text = Math.abs(value).toFixed(decimals)
  return value < 0 && Number(text) !== 0 ? MINUS + text : text
}

export interface FormattedReadout {
  readonly text: string
  /** False when the text is words, such as "Steady". */
  readonly isNumber: boolean
}

/** Text for a readout. `value` is in engine units, and is undefined when the reactor does not have it. */
export function formatReadout(
  value: number | undefined,
  { id, unit, decimals }: Pick<ReadoutDefinition, 'id' | 'unit' | 'decimals'>,
): FormattedReadout {
  if (value === undefined || Number.isNaN(value)) return { text: READOUTS.missing, isNumber: false }
  if (id === 'period' && Math.abs(value) >= STEADY_PERIOD_S)
    return { text: READOUTS.steady, isNumber: false }
  if (!Number.isFinite(value)) return { text: READOUTS.missing, isNumber: false }

  const text = formatNumber(toDisplay(value, unit), decimals)
  // The sign of reactivity says which way power goes, so it always shows.
  const plus = id === 'reactivity' && value > 0 && Number(text) !== 0 ? '+' : ''
  return { text: plus + text, isNumber: true }
}

/** A length of time in round numbers, such as "60 s", "5.5 min" or "1 h". */
export function formatDuration(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds / 5) * 5} s`
  const minutes = seconds / 60
  if (minutes < 9.75) return `${Math.round(minutes * 2) / 2} min`
  if (minutes < 59.5) return `${Math.round(minutes)} min`
  return `${Math.round((minutes / 60) * 2) / 2} h`
}

/** Simulated time as a clock, such as "0:07", "12:05" or "1:02:03". */
export function formatClock(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor(whole / 60) % 60
  const secs = String(whole % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`
}

/** Decimals needed to show every position of a slider. */
export function stepDecimals(step: number): number {
  return String(step).split('.')[1]?.length ?? 0
}

/** The nearest slider position, in display units. Removes rounding errors from unit conversion. */
export function snapToStep(value: number, min: number, step: number): number {
  return Number((min + Math.round((value - min) / step) * step).toFixed(stepDecimals(step)))
}

/** An engine value as a slider position. */
export function toSliderValue(
  engineValue: number,
  { unit, min, step }: { readonly unit: DisplayUnit; readonly min: number; readonly step: number },
): number {
  return snapToStep(toDisplay(engineValue, unit), min, step)
}
