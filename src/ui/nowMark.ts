import { formatNumber } from './format'
import { CONTROLS } from './text'

/**
 * The "now" mark of a slider: where the real thing is while it is still on its way to the slider.
 * Null when there is nothing to show, because the real value is unknown or within half a step of the
 * slider. All values are in display units.
 */
export function nowMark(
  actual: number | undefined,
  value: number,
  step: number,
  decimals: number,
): string | null {
  if (actual === undefined || !Number.isFinite(actual)) return null
  if (Math.abs(actual - value) <= step / 2) return null
  return `${CONTROLS.actual} ${formatNumber(actual, decimals)}`
}
