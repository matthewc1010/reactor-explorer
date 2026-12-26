import { expect, test } from 'vitest'
import { pwr } from '../../data/reactors/pwr'
import type { SliderControl } from '../../data/types'
import { toEngine } from '../../data/units'
import { limitLevel } from '../../ui/status'
import { createSampleSignal, type SampleSignal } from './sampleSignal'

const rods = pwr.controls.controls.find(
  (control): control is SliderControl =>
    control.kind === 'slider' && control.input === 'rodWithdrawal',
)!

/** Runs the sample for `seconds` in steps of a tenth of a second. */
function run(signal: SampleSignal, seconds: number) {
  for (let i = 0; i < seconds * 10; i++) signal.step(0.1)
}

/** The level of every PWR limit, as the sample reads now. */
const levels = (signal: SampleSignal) =>
  pwr.physics.limits.map((limit) => [limit.id, limitLevel(signal.readout(limit.readout), limit)])

test('at the reference inputs the sample sits at 100% and inside every limit', () => {
  const signal = createSampleSignal(pwr)
  for (let second = 0; second < 60; second++) {
    run(signal, 1)
    expect(levels(signal), `at ${second + 1} s`).toEqual(
      pwr.physics.limits.map((limit) => [limit.id, 'normal']),
    )
    expect(signal.status().level).toBe('normal')
  }
  expect(signal.readout('thermalPowerFraction')).toBeCloseTo(1, 1)
})

test('rods fully out raise a power warning, and rods fully in clear it', () => {
  const signal = createSampleSignal(pwr)
  run(signal, 5)
  signal.setInput('rodWithdrawal', toEngine(rods.max, rods.unit))
  run(signal, 30)
  const power = pwr.physics.limits.find((limit) => limit.id === 'power')!
  expect(['amber', 'red']).toContain(limitLevel(signal.readout(power.readout), power))
  expect(['amber', 'red']).toContain(signal.status().level)

  signal.setInput('rodWithdrawal', toEngine(rods.min, rods.unit))
  run(signal, 90)
  expect(signal.status().level).toBe('normal')
  expect(limitLevel(signal.readout(power.readout), power)).toBe('normal')
})
