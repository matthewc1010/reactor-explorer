/** The data side of the trend chart: a ring buffer of samples and the scale. No drawing here. */

export const TREND_WINDOW_S = 60
/** Enough for 60 s at ten samples a second, with one spare on each side. */
const CAPACITY = 602
const MIN_SPACING_S = 0.1

export interface TrendBuffer {
  readonly times: Float64Array
  /** NaN leaves a gap in the line. */
  readonly values: Float64Array
  /** Index of the oldest sample. */
  start: number
  length: number
}

export function createTrendBuffer(): TrendBuffer {
  return {
    times: new Float64Array(CAPACITY),
    values: new Float64Array(CAPACITY),
    start: 0,
    length: 0,
  }
}

/** Index in the arrays of sample `i`, counted from the oldest. */
export function trendIndex(buffer: TrendBuffer, i: number): number {
  return (buffer.start + i) % CAPACITY
}

/**
 * Add a sample if enough time has passed. Returns true if the chart needs a redraw. Time that goes
 * back means the simulation was reset, so the chart starts again.
 */
export function addSample(buffer: TrendBuffer, timeS: number, value: number | undefined): boolean {
  if (buffer.length > 0) {
    const last = buffer.times[trendIndex(buffer, buffer.length - 1)]!
    if (timeS < last) buffer.length = 0
    else if (timeS - last < MIN_SPACING_S - 1e-9) return false
  }
  // Keep one sample older than the window, so the line reaches the left edge.
  while (
    buffer.length === CAPACITY ||
    (buffer.length > 1 && buffer.times[trendIndex(buffer, 1)]! <= timeS - TREND_WINDOW_S)
  ) {
    buffer.start = trendIndex(buffer, 1)
    buffer.length--
  }
  const index = trendIndex(buffer, buffer.length)
  buffer.times[index] = timeS
  buffer.values[index] = value !== undefined && Number.isFinite(value) ? value : NaN
  buffer.length++
  return true
}

export interface TrendScale {
  low: number
  high: number
}

/**
 * A scale with round ends that covers every sample. The span never drops below `minSpan`, so a
 * steady value draws as a flat line and not as magnified noise. Writes to `out`, so it can run often.
 * Returns false if there is nothing to show.
 */
export function trendScale(buffer: TrendBuffer, minSpan: number, out: TrendScale): boolean {
  let low = Infinity
  let high = -Infinity
  for (let i = 0; i < buffer.length; i++) {
    const value = buffer.values[trendIndex(buffer, i)]!
    if (value < low) low = value
    if (value > high) high = value
  }
  if (low > high) return false
  const spare = Math.max(0, minSpan - (high - low)) / 2
  low -= spare
  high += spare
  const step = niceStep((high - low) / 4)
  out.low = Math.floor(low / step + 1e-9) * step
  out.high = Math.ceil(high / step - 1e-9) * step
  return true
}

/** The next number up from 1, 2 or 5 times a power of ten. */
function niceStep(size: number): number {
  const power = 10 ** Math.floor(Math.log10(size))
  const ratio = size / power
  return power * (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10)
}
