import { describe, expect, test } from 'vitest'
import { createEngine, FIXED_STEP_S } from '../../../physics/engine'
import type { EngineInputs, SliderControl } from '../../types'
import { toEngine } from '../../units'
import { validateReactor } from '../../validate'
import { controls } from './controls'
import { safeInputRanges } from './physics'
import { pwr } from './index'

const sliders = controls.controls.filter((control): control is SliderControl => {
  return control.kind === 'slider'
})
const engineDefaults: EngineInputs = Object.fromEntries(
  sliders.map((control) => [control.input, toEngine(control.default, control.unit)]),
)

test('the PWR has the five controls of section 6, in order', () => {
  expect(controls.controls.map((control) => control.kind)).toEqual(Array(5).fill('slider'))
  expect(sliders.map((control) => control.input)).toEqual([
    'rodWithdrawal',
    'boronPpm',
    'coolantFlow',
    'inletTemperatureK',
    'load',
  ])
})

test('the PWR data passes the validator', () => {
  expect(validateReactor(pwr)).toEqual([])
})

describe.each(sliders)('$label', (control) => {
  test('has a label, a unit, help text and a range with the default on a step', () => {
    expect(control.label.length).toBeGreaterThan(3)
    expect(control.help.split(' ').length).toBeGreaterThan(6)
    expect(control.min).toBeLessThan(control.default)
    expect(control.max).toBeGreaterThan(control.default)
    expect(control.step).toBeGreaterThan(0)
    expect(Number.isInteger((control.default - control.min) / control.step)).toBe(true)
    expect(Number.isInteger((control.max - control.min) / control.step)).toBe(true)
    expect(`${control.label} ${control.help}`).not.toMatch(/[–—]/)
  })

  test('its default is the reference point, so the defaults give the 100% steady state', () => {
    expect(toEngine(control.default, control.unit)).toBeCloseTo(
      pwr.physics.referenceInputs[control.input]!,
      9,
    )
  })

  test('its range covers the safe range from the physics data', () => {
    const safe = safeInputRanges[control.input as keyof typeof safeInputRanges]
    expect(toEngine(control.min, control.unit)).toBeLessThanOrEqual(safe.min + 1e-9)
    expect(toEngine(control.max, control.unit)).toBeGreaterThanOrEqual(safe.max - 1e-9)
  })

  // Inside the safe range the reactor settles. Past it, the end is there to show a trip.
  test.each(['min', 'max'] as const)('at its %s, trips only if past the safe range', (end) => {
    const value = toEngine(control[end], control.unit)
    const safe = safeInputRanges[control.input as keyof typeof safeInputRanges]
    const pastSafe = value < safe.min - 1e-9 || value > safe.max + 1e-9
    const { scram, readouts } = settle({ [control.input]: value })
    expect(scram !== null, `scram: ${scram?.cause}`).toBe(pastSafe)
    for (const reading of Object.values(readouts)) expect(Number.isNaN(reading)).toBe(false)
  })
})

/** Runs from full power with some inputs changed, for up to `seconds`. Stops at a trip. */
function settle(change: EngineInputs, seconds = 300) {
  const engine = createEngine(pwr.physics)
  const targets = { ...engineDefaults, ...change }
  for (let i = 0; i < Math.round(seconds / FIXED_STEP_S); i++) {
    engine.step(FIXED_STEP_S, targets)
    if (i % 50 === 0 && engine.snapshot().scram) break
  }
  return engine.snapshot()
}

test('the numbers in the help text match the model', () => {
  const reference = pwr.physics.referenceInputs
  const power = (change: EngineInputs) => settle(change, 600).readouts.thermalPowerFraction!
  // "50% settles at about 61% power, and 20% at about 28%"
  expect(power({ load: 0.5 })).toBeCloseTo(0.61, 1)
  expect(power({ load: 0.2 })).toBeCloseTo(0.28, 1)
  // "only about 10 ppm below the normal setting power reaches its trip level"
  expect(settle({ boronPpm: reference.boronPpm! - 5 }).scram).toBeNull()
  expect(settle({ boronPpm: reference.boronPpm! - 15 }).scram?.cause).toBe('power')
  // "at 288 °C or colder the reactor trips"
  expect(settle({ inletTemperatureK: toEngine(290, '°C') }).scram).toBeNull()
  expect(settle({ inletTemperatureK: toEngine(288, '°C') }).scram?.cause).toBe('power')
  // "at about 115% or more power trips the reactor"
  expect(settle({ load: 1.1 }).scram).toBeNull()
  expect(settle({ load: 1.15 }).scram?.cause).toBe('power')
  // Pumps off trips on low flow.
  expect(settle({ coolantFlow: 0 }).scram?.cause).toBe('coolant-flow')
})

test('the turbine heat demand says that it moves power through the water temperature', () => {
  const load = sliders.find((control) => control.input === 'load')!
  expect(load.label).toMatch(/heat/i)
  expect(load.help).toMatch(/hotter/)
  expect(load.help).toMatch(/not set reactor power directly/)
  expect(load.help).toMatch(/less than the demand/)
})
