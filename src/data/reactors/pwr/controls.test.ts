import { describe, expect, test } from 'vitest'
import { createEngine, FIXED_STEP_S } from '../../../physics/engine'
import type { EngineInputs, SliderControl } from '../../types'
import { toEngine } from '../../units'
import { validateReactor } from '../../validate'
import { controls } from './controls'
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

  // PROVISIONAL with the stub physics. When 2.1 merges, the ranges come from its safe ranges.
  test.each(['min', 'max'] as const)('settles without a trip at its %s', (end) => {
    const engine = createEngine(pwr.physics)
    const targets = { ...engineDefaults, [control.input]: toEngine(control[end], control.unit) }
    for (let i = 0; i < Math.round(300 / FIXED_STEP_S); i++) engine.step(FIXED_STEP_S, targets)
    const { scram, readouts } = engine.snapshot()
    expect(scram).toBeNull()
    for (const value of Object.values(readouts)) expect(Number.isNaN(value)).toBe(false)
  })
})

test('the turbine heat demand says that it moves power through the water temperature', () => {
  const load = sliders.find((control) => control.input === 'load')!
  expect(load.label).toMatch(/heat/i)
  expect(load.help).toMatch(/hotter/)
  expect(load.help).toMatch(/not set reactor power directly/)
  expect(load.help).toMatch(/less than the demand/)
})
