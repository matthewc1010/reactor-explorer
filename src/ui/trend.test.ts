import { expect, test } from 'vitest'
import { addSample, createTrendBuffer, trendIndex, trendScale } from './trend'

function filled(seconds: number, stepS: number, value: (t: number) => number | undefined) {
  const buffer = createTrendBuffer()
  for (let i = 0; i * stepS <= seconds; i++) addSample(buffer, i * stepS, value(i * stepS))
  return buffer
}

test.each([1 / 60, 0.1, 1])('keeps the last 60 seconds with a sample every %d s', (stepS) => {
  const buffer = filled(200, stepS, (t) => t)
  const oldest = buffer.times[trendIndex(buffer, 0)]!
  const newest = buffer.times[trendIndex(buffer, buffer.length - 1)]!
  expect(newest - oldest).toBeGreaterThanOrEqual(59.9)
  expect(newest - oldest).toBeLessThanOrEqual(60 + 2 * Math.max(stepS, 0.1) + 1e-6)
  for (let i = 1; i < buffer.length; i++)
    expect(buffer.times[trendIndex(buffer, i)]!).toBeGreaterThan(
      buffer.times[trendIndex(buffer, i - 1)]!,
    )
})

test('a paused clock adds nothing, and a reset clears the chart', () => {
  const buffer = filled(10, 1, () => 5)
  expect(addSample(buffer, 10, 5)).toBe(false)
  expect(buffer.length).toBe(11)
  expect(addSample(buffer, 0, 7)).toBe(true)
  expect(buffer.length).toBe(1)
})

test('a missing or infinite value leaves a gap and does not change the scale', () => {
  const buffer = filled(4, 1, (t) => (t === 2 ? undefined : t === 3 ? Infinity : 10))
  const scale = { low: 0, high: 0 }
  expect(Number.isNaN(buffer.values[trendIndex(buffer, 2)])).toBe(true)
  expect(trendScale(buffer, 4, scale)).toBe(true)
  expect(scale.low).toBeLessThanOrEqual(8)
  expect(scale.high).toBeGreaterThanOrEqual(12)
  expect(scale.high).toBeLessThan(20)
})

test('no values means no scale', () => {
  const scale = { low: 0, high: 1 }
  expect(trendScale(createTrendBuffer(), 1, scale)).toBe(false)
  expect(
    trendScale(
      filled(3, 1, () => undefined),
      1,
      scale,
    ),
  ).toBe(false)
})

test.each([
  [3390, 3410],
  [-6500, 12],
  [0.1, 0.4],
  [-3, -2],
])('the scale covers %d to %d with round ends', (low, high) => {
  const scale = { low: 0, high: 0 }
  trendScale(
    filled(10, 1, (t) => low + ((high - low) * t) / 10),
    0.01,
    scale,
  )
  expect(scale.low).toBeLessThanOrEqual(low + 1e-9)
  expect(scale.high).toBeGreaterThanOrEqual(high - 1e-9)
  expect(scale.high - scale.low).toBeLessThan(2.1 * (high - low))
})
