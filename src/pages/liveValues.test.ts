import { expect, test } from 'vitest'
import { controlDefaults } from '../app/startSimulation'
import { pwr } from '../data/reactors/pwr'
import type { EngineInputs } from '../data/types'
import { createEngine, FIXED_STEP_S } from '../physics/engine'
import { actualInput } from './liveValues'

const reference = pwr.physics.referenceInputs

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
    boronPpm: reference.boronPpm! + 100,
    inletTemperatureK: reference.inletTemperatureK! + 10,
    load: reference.load! - 0.2,
  }
  const now = run(engine, 1, targets)
  const rates = pwr.physics.inputRatesPerS!
  expect(actualInput(now, 'boronPpm')).toBeCloseTo(reference.boronPpm! + rates.boronPpm!, 6)
  expect(actualInput(now, 'inletTemperatureK')).toBeCloseTo(
    reference.inletTemperatureK! + rates.inletTemperatureK!,
    6,
  )
  expect(actualInput(now, 'load')).toBeCloseTo(reference.load! - rates.load!, 6)
  // Still on the way, so the slider shows a "now" mark.
  expect(actualInput(now, 'boronPpm')).toBeLessThan(reference.boronPpm! + 100)
})

test('in a SCRAM the rods show their real position, not the slider', () => {
  const engine = createEngine(pwr.physics)
  const targets = controlDefaults(pwr.controls)
  engine.scram('manual')
  const now = run(engine, 1, targets)
  // The engine still follows the slider for the rod input, but the rods are falling.
  expect(now.inputs.rodWithdrawal).toBeCloseTo(reference.rodWithdrawal!, 9)
  expect(actualInput(now, 'rodWithdrawal')).toBe(now.rodWithdrawal)
  expect(actualInput(now, 'rodWithdrawal')).toBeLessThan(reference.rodWithdrawal!)
  const later = run(engine, pwr.physics.rods.scramTimeS, targets)
  expect(actualInput(later, 'rodWithdrawal')).toBe(0)
})

test('out of a SCRAM, the rods follow their slider at their own speed', () => {
  const engine = createEngine(pwr.physics)
  // Rods in by 10%, which takes several seconds at their speed.
  const target = reference.rodWithdrawal! - 0.1
  const now = run(engine, 1, { ...controlDefaults(pwr.controls), rodWithdrawal: target })
  expect(actualInput(now, 'rodWithdrawal')).toBeCloseTo(
    reference.rodWithdrawal! - pwr.physics.inputRatesPerS!.rodWithdrawal!,
    6,
  )
  expect(actualInput(now, 'rodWithdrawal')).toBeGreaterThan(target)
  expect(actualInput(now, 'rodWithdrawal')).toBe(now.inputs.rodWithdrawal)
})

test('coolant flow shows the real flow through the core while the pumps change speed', () => {
  const engine = createEngine(pwr.physics)
  const targets = { ...controlDefaults(pwr.controls), coolantFlow: 0.5 }
  const now = run(engine, 2, targets)
  // The engine takes the new flow at once, but the pumps are still running down.
  expect(now.inputs.coolantFlow).toBe(0.5)
  expect(actualInput(now, 'coolantFlow')).toBe(now.readouts.coolantFlow)
  expect(actualInput(now, 'coolantFlow')).toBeGreaterThan(0.6)
  expect(actualInput(now, 'coolantFlow')).toBeLessThan(1)
  const later = run(engine, 120, targets)
  expect(actualInput(later, 'coolantFlow')).toBeCloseTo(0.5, 3)
})
