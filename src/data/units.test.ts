import { expect, test } from 'vitest'
import type { DisplayUnit } from './types'
import { toDisplay, toEngine } from './units'

test.each<[number, DisplayUnit, number]>([
  [0.75, '%', 75],
  [573.15, '°C', 300],
  [30, 'Δ°C', 30],
  [15.5e6, 'MPa', 15.5],
  [3.4e9, 'MWt', 3400],
  [1.1e9, 'MWe', 1100],
  [5e6, 'kWt', 5000],
  [2e6, 'kWe', 2000],
  [-120, 'pcm', -120],
  [800, 'ppm', 800],
  [12, 's', 12],
  [0.5, '°', 90],
  [3, 'pipes', 3],
])('%d in engine units is %s %d', (engine, unit, display) => {
  expect(toDisplay(engine, unit)).toBeCloseTo(display, 9)
  expect(toEngine(display, unit) / engine).toBeCloseTo(1, 12)
})
