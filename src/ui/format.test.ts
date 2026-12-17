import { expect, test } from 'vitest'
import type { DisplayUnit, ReadoutId } from '../data/types'
import { toEngine } from '../data/units'
import {
  formatClock,
  formatDuration,
  formatNumber,
  formatReadout,
  snapToStep,
  stepDecimals,
  toSliderValue,
} from './format'

test.each<[ReadoutId, DisplayUnit, number, number | undefined, string]>([
  ['thermalPower', 'MWt', 0, 3400e6, '3400'],
  ['efficiency', '%', 1, 0.3314, '33.1'],
  ['coolantOutletTemperature', '°C', 0, 599.15, '326'],
  ['boilingMargin', 'Δ°C', 0, -3, '−3'],
  ['reactivity', 'pcm', 0, 12, '+12'],
  ['reactivity', 'pcm', 0, -6500, '−6500'],
  ['reactivity', 'pcm', 0, 0.2, '0'],
  ['reactivity', 'pcm', 0, -0.2, '0'],
  ['period', 's', 0, 45, '45'],
  ['period', 's', 0, -80, '−80'],
])('%s in %s with %d decimals: %d is "%s"', (id, unit, decimals, value, text) => {
  expect(formatReadout(value, { id, unit, decimals })).toEqual({ text, isNumber: true })
})

test.each([Infinity, -Infinity, 50_000, -50_000])('a period of %d s is steady', (value) => {
  const definition = { id: 'period', unit: 's', decimals: 0 } as const
  expect(formatReadout(value, definition)).toEqual({ text: 'Steady', isNumber: false })
})

test.each([undefined, NaN, Infinity])('a value of %s shows as missing', (value) => {
  const definition = { id: 'pressure', unit: 'MPa', decimals: 1 } as const
  expect(formatReadout(value, definition)).toEqual({ text: 'No data', isNumber: false })
})

test('numbers keep their decimals and never show minus zero', () => {
  expect(formatNumber(5, 1)).toBe('5.0')
  expect(formatNumber(-0.04, 1)).toBe('0.0')
})

test.each([
  [60, '60 s'],
  [61.4, '60 s'],
  [330, '5.5 min'],
  [597, '10 min'],
  [604, '10 min'],
  [3590, '1 h'],
  [3610, '1 h'],
])('%d seconds is "%s"', (seconds, text) => {
  expect(formatDuration(seconds)).toBe(text)
})

test('slider positions survive the trip through engine units', () => {
  const temperature = { unit: '°C', min: 272, step: 0.1 } as const
  for (let i = 0; i <= 300; i++) {
    const shown = Number((272 + i / 10).toFixed(1))
    expect(toSliderValue(toEngine(shown, '°C'), temperature)).toBe(shown)
  }
})

test('snapping follows the step and starts at the minimum', () => {
  expect(snapToStep(603, 601, 5)).toBe(601)
  expect(snapToStep(604, 601, 5)).toBe(606)
  expect([1, 0.5, 0.25].map(stepDecimals)).toEqual([0, 1, 2])
})

test.each([
  [0, '0:00'],
  [7.9, '0:07'],
  [725, '12:05'],
  [3723, '1:02:03'],
  [-3, '0:00'],
  [Number.NaN, '0:00'],
])('simulated time %s s shows as %s', (seconds, text) => {
  expect(formatClock(seconds)).toBe(text)
})
