/**
 * The data side of the trend chart: a ring buffer of samples and the scale. No drawing here.
 *
 * The chart shows the last 60 seconds as the user lives them, at any simulation speed. So each sample
 * has two times. `shownS` is real time that only runs while the simulation runs, and it sets the place
 * on the chart. `simulatedS` only says how much simulated time the chart covers. When the speed changes,
 * the old samples stay where they are and new ones arrive at the new speed.
 */

export const TREND_WINDOW_S = 60
/** Enough for 60 s at ten samples a second, with one spare on each side. */
const CAPACITY = 602
const MIN_SPACING_S = 0.1
/** A longer wait than this is a pause or a hidden tab, and not time that the user watched. */
const LONGEST_FRAME_S = 0.25
/** How far back to look for the present speed. */
const SPEED_WINDOW_S = 1

export interface TrendBuffer {
  readonly shownS: Float64Array
  readonly simulatedS: Float64Array
  /** NaN leaves a gap in the line. */
  readonly values: Float64Array
  /** Index of the oldest sample. */
  start: number
  length: number
  /** The clocks at the last call that saw time move. */
  run: number | null
  nowMs: number
  clockShownS: number
  clockSimulatedS: number
}

export function createTrendBuffer(): TrendBuffer {
  return {
    shownS: new Float64Array(CAPACITY),
    simulatedS: new Float64Array(CAPACITY),
    values: new Float64Array(CAPACITY),
    start: 0,
    length: 0,
    run: null,
    nowMs: 0,
    clockShownS: 0,
    clockSimulatedS: 0,
  }
}

/** Index in the arrays of sample `i`, counted from the oldest. */
export function trendIndex(buffer: TrendBuffer, i: number): number {
  return (buffer.start + i) % CAPACITY
}

/**
 * Call it on every frame. Returns true if it added a sample, so the chart needs a redraw. A new `run`
 * number, or simulated time that goes back, means that the simulation started again, so the chart does
 * too. `nowMs` is real time.
 */
export function addSample(
  buffer: TrendBuffer,
  run: number,
  simulatedS: number,
  nowMs: number,
  value: number | undefined,
): boolean {
  if (run !== buffer.run || simulatedS < buffer.clockSimulatedS) {
    buffer.run = run
    buffer.start = 0
    buffer.length = 0
    buffer.clockShownS = 0
  } else {
    if (simulatedS === buffer.clockSimulatedS) return false
    buffer.clockShownS += Math.min(LONGEST_FRAME_S, (nowMs - buffer.nowMs) / 1000)
  }
  buffer.clockSimulatedS = simulatedS
  buffer.nowMs = nowMs

  const shownS = buffer.clockShownS
  if (buffer.length > 0) {
    const last = buffer.shownS[trendIndex(buffer, buffer.length - 1)]!
    if (shownS - last < MIN_SPACING_S - 1e-9) return false
  }
  // Keep one sample older than the window, so the line reaches the left edge.
  while (
    buffer.length === CAPACITY ||
    (buffer.length > 1 && buffer.shownS[trendIndex(buffer, 1)]! <= shownS - TREND_WINDOW_S)
  ) {
    buffer.start = trendIndex(buffer, 1)
    buffer.length--
  }
  const index = trendIndex(buffer, buffer.length)
  buffer.shownS[index] = shownS
  buffer.simulatedS[index] = simulatedS
  buffer.values[index] = value !== undefined && Number.isFinite(value) ? value : NaN
  buffer.length++
  return true
}

/**
 * Simulated time from the left edge of the chart to now, s. Until the chart is full, the empty part
 * counts at the present speed.
 */
export function trendCoversS(buffer: TrendBuffer): number {
  if (buffer.length < 2) return TREND_WINDOW_S
  const newest = trendIndex(buffer, buffer.length - 1)
  const oldest = buffer.start
  const shownS = buffer.shownS[newest]! - buffer.shownS[oldest]!
  const simulatedS = buffer.simulatedS[newest]! - buffer.simulatedS[oldest]!
  if (shownS >= TREND_WINDOW_S) return simulatedS * (TREND_WINDOW_S / shownS)

  let i = buffer.length - 2
  while (i > 0 && buffer.shownS[newest]! - buffer.shownS[trendIndex(buffer, i)]! < SPEED_WINDOW_S)
    i--
  const before = trendIndex(buffer, i)
  const speed =
    (buffer.simulatedS[newest]! - buffer.simulatedS[before]!) /
    (buffer.shownS[newest]! - buffer.shownS[before]!)
  return simulatedS + (TREND_WINDOW_S - shownS) * speed
}

export interface TrendScale {
  low: number
  high: number
}

/**
 * A scale with round ends that covers every sample. The span has a lower limit, so a steady value draws
 * as a flat line and not as magnified noise. Writes to `out`, so it can run often. Returns false if
 * there is nothing to show.
 */
export function trendScale(buffer: TrendBuffer, decimals: number, out: TrendScale): boolean {
  let low = Infinity
  let high = -Infinity
  for (let i = 0; i < buffer.length; i++) {
    const value = buffer.values[trendIndex(buffer, i)]!
    if (value < low) low = value
    if (value > high) high = value
  }
  if (low > high) return false
  const minSpan = Math.max(4 * 10 ** -decimals, Math.max(Math.abs(low), Math.abs(high)) * 0.02)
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
