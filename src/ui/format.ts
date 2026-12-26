import type { DisplayUnit, ReadoutDefinition } from '../data/types'
import { toDisplay } from '../data/units'
import { DURATION_UNITS, READOUTS } from './text'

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

/**
 * A length of time in round numbers, such as "60 s", "5.5 min" or "1 h". The spoken form has the unit
 * in words, such as "60 seconds" or "1 hour", for screen readers.
 */
export function formatDuration(seconds: number, form: 'symbol' | 'spoken' = 'symbol'): string {
  const [amount, unit] = roundDuration(seconds)
  const words = DURATION_UNITS[unit]
  return `${amount} ${form === 'symbol' ? words.symbol : amount === 1 ? words.one : words.many}`
}

function roundDuration(seconds: number): [number, keyof typeof DURATION_UNITS] {
  if (seconds < 90) return [Math.round(seconds / 5) * 5, 's']
  const minutes = seconds / 60
  if (minutes < 9.75) return [Math.round(minutes * 2) / 2, 'min']
  if (minutes < 59.5) return [Math.round(minutes), 'min']
  return [Math.round((minutes / 60) * 2) / 2, 'h']
}

/** Total of the delayed neutron fractions, as pcm. Reactivity in dollars is reactivity / this. */
export function dollarPcm(beta: readonly number[]): number {
  return beta.reduce((sum, value) => sum + value, 0) * 1e5
}

/**
 * Reactivity in dollars, such as "+$0.12" or "−$7.69", and the same for screen readers. Undefined when
 * there is no value to show.
 */
export function formatDollars(
  reactivityPcm: number | undefined,
  pcmPerDollar: number,
): { readonly text: string; readonly spoken: string } | undefined {
  if (reactivityPcm === undefined || !Number.isFinite(reactivityPcm) || !(pcmPerDollar > 0))
    return undefined
  const dollars = reactivityPcm / pcmPerDollar
  const number = formatNumber(dollars, 2)
  const magnitude = number.replace(MINUS, '')
  const sign = number === magnitude ? (Number(magnitude) === 0 ? '' : '+') : MINUS
  return {
    text: `${sign}${READOUTS.dollars.symbol}${magnitude}`,
    spoken: `${sign}${magnitude} ${READOUTS.dollars.spoken}`,
  }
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
