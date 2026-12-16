import { expect, test } from 'vitest'
import {
  type TrendBuffer,
  addSample,
  createTrendBuffer,
  trendCoversS,
  trendIndex,
  trendScale,
} from './trend'

/** Plays frames into a chart, as the shared loop does. */
function player(buffer: TrendBuffer, value: (simulatedS: number) => number | undefined = (s) => s) {
  let nowMs = 1000
  let simulatedS = 0
  let run = 1
  return {
    play(seconds: number, speed: number, frameMs = 20) {
      for (let i = 0; i < (seconds * 1000) / frameMs; i++) {
        nowMs += frameMs
        simulatedS += (frameMs / 1000) * speed
        addSample(buffer, run, simulatedS, nowMs, value(simulatedS))
      }
    },
    restart() {
      run++
      simulatedS = 0
    },
  }
}

const at = (buffer: TrendBuffer, i: number) => trendIndex(buffer, i < 0 ? buffer.length + i : i)
const shownSpan = (buffer: TrendBuffer) =>
  buffer.shownS[at(buffer, -1)]! - buffer.shownS[at(buffer, 0)]!

test.each([
  [1, 60],
  [10, 600],
  [60, 3600],
])('at %dx the chart holds 60 watched seconds and covers %d simulated ones', (speed, covers) => {
  const buffer = createTrendBuffer()
  const { play } = player(buffer)
  play(5, speed)
  expect(trendCoversS(buffer) / covers).toBeCloseTo(1, 2)
  play(150, speed)
  expect(shownSpan(buffer)).toBeGreaterThanOrEqual(59.9)
  expect(shownSpan(buffer)).toBeLessThanOrEqual(60.3)
  expect(trendCoversS(buffer) / covers).toBeCloseTo(1, 2)
})

test('a change of speed leaves old samples in place and moves the covered time over', () => {
  const buffer = createTrendBuffer()
  const { play } = player(buffer)
  play(60, 1)
  const before = buffer.shownS[at(buffer, -1)]!
  play(30, 10)
  expect(buffer.shownS[at(buffer, -1)]! - before).toBeCloseTo(30, 1)
  // Half at 1x and half at 10x
  expect(trendCoversS(buffer)).toBeGreaterThan(325)
  expect(trendCoversS(buffer)).toBeLessThan(335)
  play(31, 10)
  expect(trendCoversS(buffer) / 600).toBeCloseTo(1, 2)
})

test('a pause adds nothing and takes no room', () => {
  const buffer = createTrendBuffer()
  addSample(buffer, 1, 5, 0, 1)
  addSample(buffer, 1, 5.1, 100, 1)
  expect(addSample(buffer, 1, 5.1, 50_000, 1)).toBe(false)
  addSample(buffer, 1, 5.2, 60_000, 1)
  expect(shownSpan(buffer)).toBeLessThan(0.4)
})

test('a restart clears the chart, even if simulated time has already passed the old value', () => {
  const buffer = createTrendBuffer()
  addSample(buffer, 1, 2, 0, 1)
  addSample(buffer, 1, 3, 100, 1)
  expect(addSample(buffer, 2, 4, 200, 1)).toBe(true)
  expect(buffer.length).toBe(1)

  const { play, restart } = player(buffer)
  play(5, 60)
  restart()
  play(0.2, 60)
  expect(buffer.length).toBeLessThanOrEqual(3)
})

test.each([undefined, NaN, Infinity])(
  'a newest value of %s keeps the scale and the line',
  (last) => {
    const buffer = createTrendBuffer()
    const { play } = player(buffer, (s) => (s > 3 ? last : 10))
    play(3.5, 1)
    const scale = { low: 0, high: 0 }
    expect(Number.isNaN(buffer.values[at(buffer, -1)])).toBe(true)
    expect(trendScale(buffer, 0, scale)).toBe(true)
    expect(scale.low).toBeLessThanOrEqual(8)
    expect(scale.high).toBeGreaterThanOrEqual(12)
    expect(scale.high).toBeLessThan(20)
  },
)

test('no values means no scale', () => {
  const buffer = createTrendBuffer()
  expect(trendScale(buffer, 0, { low: 0, high: 1 })).toBe(false)
  player(buffer, () => undefined).play(1, 1)
  expect(trendScale(buffer, 0, { low: 0, high: 1 })).toBe(false)
})

test.each([
  [3390, 3590],
  [-6500, 12],
  [0.1, 0.4],
  [-3, -2],
])('the scale covers %d to %d with round ends', (low, high) => {
  const buffer = createTrendBuffer()
  player(buffer, (s) => low + ((high - low) * Math.min(s, 10)) / 10).play(10, 1)
  addSample(buffer, 1, 11, 1e6, low)
  addSample(buffer, 1, 12, 2e6, high)
  const scale = { low: 0, high: 0 }
  trendScale(buffer, 3, scale)
  expect(scale.low).toBeLessThanOrEqual(low + 1e-9)
  expect(scale.high).toBeGreaterThanOrEqual(high - 1e-9)
  expect(scale.high - scale.low).toBeLessThan(2.1 * (high - low))
})
