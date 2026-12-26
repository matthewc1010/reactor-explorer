import { describe, expect, test } from 'vitest'
import { createEngine, FIXED_STEP_S } from '../../../physics/engine'
import type { EngineInputId, EngineInputs, SliderControl } from '../../types'
import { toEngine } from '../../units'
import { validateReactor } from '../../validate'
import { controls } from './controls'
import { safeInputRanges } from './physics'
import { pwr } from './index'

const sliders = controls.controls.filter((control): control is SliderControl => {
  return control.kind === 'slider'
})
/** Typed by input, so a slider with no safe range shows up as a failed check, not a crash. */
const safeRanges: Partial<Record<EngineInputId, { min: number; max: number }>> = safeInputRanges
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
    const safe = safeRanges[control.input]
    if (!safe) throw new Error(`physics.ts has no safe range for "${control.input}"`)
    expect(toEngine(control.min, control.unit)).toBeLessThanOrEqual(safe.min + 1e-9)
    expect(toEngine(control.max, control.unit)).toBeGreaterThanOrEqual(safe.max - 1e-9)
  })

  // Inside the safe range the reactor settles. Past it, the end is there to show a trip.
  test.each(['min', 'max'] as const)('at its %s, trips only if past the safe range', (end) => {
    const value = toEngine(control[end], control.unit)
    const safe = safeRanges[control.input]
    if (!safe) throw new Error(`physics.ts has no safe range for "${control.input}"`)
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

describe('the numbers in the help text match the model', () => {
  const reference = pwr.physics.referenceInputs
  const help = (input: EngineInputId) => sliders.find((control) => control.input === input)!.help
  const power = (change: EngineInputs) => settle(change, 600).readouts.thermalPowerFraction!

  test('rods: "pulling them fully out raises power by only about 2%"', () => {
    expect(help('rodWithdrawal')).toContain('only about 2%')
    const fullyOut = power({ rodWithdrawal: 1 })
    expect(fullyOut).toBeGreaterThan(1.015)
    expect(fullyOut).toBeLessThan(1.03)
  })

  test('boron: "15 ppm below the normal setting is enough to trip the reactor"', () => {
    expect(help('boronPpm')).toContain('15 ppm below the normal setting')
    expect(settle({ boronPpm: reference.boronPpm! - 10 }).scram).toBeNull()
    expect(settle({ boronPpm: reference.boronPpm! - 15 }).scram?.cause).toBe('power')
  })

  test('boron: it changes a few ppm each second, so a big change takes a few minutes', () => {
    const rate = pwr.physics.inputRatesPerS!.boronPpm!
    expect(help('boronPpm')).toContain(`changes by ${rate} ppm each second`)
    expect(help('boronPpm')).toContain('a few minutes')
    // In the engine: 100 s after the slider goes to its top, boron has moved 100 x rate.
    const boron = sliders.find((control) => control.input === 'boronPpm')!
    const after = settle({ boronPpm: boron.max }, 100).inputs.boronPpm!
    expect(after - reference.boronPpm!).toBeCloseTo(100 * rate, 0)
    // The whole slider takes between 2 and 10 minutes.
    expect((boron.max - boron.min) / rate).toBeGreaterThan(120)
    expect((boron.max - boron.min) / rate).toBeLessThan(600)
  })

  test('flow: the warning and trip levels are the limit data, and the engine trips below the trip level', () => {
    const flow = pwr.physics.limits.find((limit) => limit.id === 'coolant-flow')!
    const percent = (fraction: number) => Math.round(fraction * 100)
    expect(help('coolantFlow')).toContain(`Below ${percent(flow.amber)}% a warning shows`)
    expect(help('coolantFlow')).toContain(`below ${percent(flow.scram!)}% the reactor trips`)
    expect(settle({ coolantFlow: flow.scram! + 0.01 }).scram).toBeNull()
    expect(settle({ coolantFlow: flow.scram! - 0.01 }).scram?.cause).toBe('coolant-flow')
    // Pumps off trips on low flow too.
    expect(settle({ coolantFlow: 0 }).scram?.cause).toBe('coolant-flow')
  })

  test('inlet: the reading is within about half a degree near normal, and about 7 °C low at the warm end', () => {
    expect(help('inletTemperatureK')).toContain('within about half a degree')
    expect(help('inletTemperatureK')).toContain('about 7 °C below it at the warm end')
    const inlet = sliders.find((control) => control.input === 'inletTemperatureK')!
    const reading = (celsius: number) =>
      settle({ inletTemperatureK: toEngine(celsius, '°C') }, 600).readouts.coolantInletTemperature!
    expect(Math.abs(reading(290) - toEngine(290, '°C'))).toBeLessThan(0.75)
    expect(Math.abs(reading(294) - toEngine(294, '°C'))).toBeLessThan(0.75)
    const warmGap = toEngine(inlet.max, '°C') - reading(inlet.max)
    expect(warmGap).toBeGreaterThan(6)
    expect(warmGap).toBeLessThan(8)
  })

  test('inlet: "at 288 °C or colder the reactor trips"', () => {
    expect(help('inletTemperatureK')).toContain('at 288 °C or colder the reactor trips')
    expect(settle({ inletTemperatureK: toEngine(290, '°C') }).scram).toBeNull()
    expect(settle({ inletTemperatureK: toEngine(288, '°C') }).scram?.cause).toBe('power')
  })

  test('turbine: "50% settles at about 61% power, and 20% at about 28%", and about 115% trips', () => {
    expect(help('load')).toContain('50% settles at about 61% power, and 20% at about 28%')
    expect(power({ load: 0.5 })).toBeCloseTo(0.61, 1)
    expect(power({ load: 0.2 })).toBeCloseTo(0.28, 1)
    expect(help('load')).toContain('at about 115% or more power trips the reactor')
    expect(settle({ load: 1.1 }).scram).toBeNull()
    expect(settle({ load: 1.15 }).scram?.cause).toBe('power')
  })
})

test('the turbine heat demand says that it moves power through the water temperature', () => {
  const load = sliders.find((control) => control.input === 'load')!
  expect(load.label).toMatch(/heat/i)
  expect(load.help).toMatch(/hotter/)
  expect(load.help).toMatch(/not set reactor power directly/)
  expect(load.help).toMatch(/less than the demand/)
})
