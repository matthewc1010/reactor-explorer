import { expect, test } from 'vitest'
import { controlDefaults } from '../app/startSimulation'
import { pwr } from '../data/reactors/pwr'
import type { EngineInputs } from '../data/types'
import { createEngine, FIXED_STEP_S } from '../physics/engine'
import { actualInput } from './liveValues'

function run(engine: ReturnType<typeof createEngine>, seconds: number, targets: EngineInputs) {
  for (let i = 0; i < Math.round(seconds / FIXED_STEP_S); i++) engine.step(FIXED_STEP_S, targets)
  return engine.snapshot()
}

test('there is no real position before the first snapshot', () => {
  expect(actualInput(null, 'boronPpm')).toBeUndefined()
})

test('every slider of the PWR has a real position from the first snapshot', () => {
  const snapshot = createEngine(pwr.physics).snapshot()
  for (const [input, value] of Object.entries(controlDefaults(pwr.controls))) {
    expect(actualInput(snapshot, input as keyof EngineInputs), input).toBeCloseTo(value, 9)
  }
})

test('inputs that lag their slider show where they are now', () => {
  const engine = createEngine(pwr.physics)
  const targets = {
    ...controlDefaults(pwr.controls),
    boronPpm: 900,
    inletTemperatureK: 575.15,
    load: 0.8,
  }
  const now = run(engine, 1, targets)
  const rates = pwr.physics.inputRatesPerS!
  expect(actualInput(now, 'boronPpm')).toBeCloseTo(800 + rates.boronPpm!, 6)
  expect(actualInput(now, 'inletTemperatureK')).toBeCloseTo(565.15 + rates.inletTemperatureK!, 6)
  expect(actualInput(now, 'load')).toBeCloseTo(1 - rates.load!, 6)
  // Still on the way, so the slider shows a "now" mark.
  expect(actualInput(now, 'boronPpm')).toBeLessThan(900)
})

test('in a SCRAM the rods show their real position, not the slider', () => {
  const engine = createEngine(pwr.physics)
  const targets = controlDefaults(pwr.controls)
  engine.scram('manual')
  const now = run(engine, 1, targets)
  // The engine still follows the slider for the rod input, but the rods are falling.
  expect(now.inputs.rodWithdrawal).toBeCloseTo(0.7, 9)
  expect(actualInput(now, 'rodWithdrawal')).toBe(now.rodWithdrawal)
  expect(actualInput(now, 'rodWithdrawal')).toBeLessThan(0.7)
  const later = run(engine, pwr.physics.rods.scramTimeS, targets)
  expect(actualInput(later, 'rodWithdrawal')).toBe(0)
})

test('out of a SCRAM, the rods follow their slider at their own speed', () => {
  const engine = createEngine(pwr.physics)
  const now = run(engine, 1, { ...controlDefaults(pwr.controls), rodWithdrawal: 0.8 })
  expect(actualInput(now, 'rodWithdrawal')).toBeCloseTo(
    0.7 + pwr.physics.inputRatesPerS!.rodWithdrawal!,
    6,
  )
  expect(actualInput(now, 'rodWithdrawal')).toBe(now.inputs.rodWithdrawal)
})
