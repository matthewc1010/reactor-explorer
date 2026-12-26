import { expect, test } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { ReadoutId } from '../data/types'
import { trackReadout } from '../ui/status'
import { LIMIT_MARGINS } from '../ui/text'
import { planReadouts } from './readoutPlan'

const values: Partial<Record<ReadoutId, number>> = {}
const plan = planReadouts(pwr, (id) => values[id])
const fuelLimit = pwr.physics.limits.find((limit) => limit.id === 'fuel-temperature')!
const margin = plan.rows.find((row) => row.key === 'margin-fuel-temperature')!

test('every readout in the data is shown once, as a trend or a row', () => {
  const shown = [...plan.trends, ...plan.rows].filter((row) => !row.derived)
  expect(shown.map((row) => row.definition)).toEqual(
    expect.arrayContaining([...pwr.controls.readouts]),
  )
  expect(shown).toHaveLength(pwr.controls.readouts.length)
  expect(plan.trends.map((row) => row.definition.id)).toEqual(
    pwr.controls.readouts.filter((row) => row.trend).map((row) => row.id),
  )
})

test('each readout has the limits that act on it', () => {
  for (const row of [...plan.trends, ...plan.rows].filter((each) => !each.derived)) {
    expect(row.limits).toEqual(
      pwr.physics.limits.filter((limit) => limit.readout === row.definition.id),
    )
  }
})

test('the fuel margin is the distance to the SCRAM level, after the boiling margin', () => {
  expect(margin.definition).toMatchObject({
    label: LIMIT_MARGINS['fuel-temperature']!.label,
    unit: 'Δ°C',
  })
  values.fuelCentrelineTemperature = 1200
  expect(margin.getValue()).toBeCloseTo(fuelLimit.scram! - 1200, 9)
  values.fuelCentrelineTemperature = undefined
  expect(margin.getValue()).toBeUndefined()
  const keys = plan.rows.map((row) => row.key)
  expect(keys.indexOf('margin-fuel-temperature')).toBe(keys.indexOf('boilingMargin') + 1)
})

test('the fuel margin turns amber and red at the same moments as the fuel temperature', () => {
  const fuel = plan.trends.find((row) => row.definition.id === 'fuelCentrelineTemperature')!
  const trackFuel = trackReadout(fuel.definition, fuel.limits)
  const trackMargin = trackReadout(margin.definition, margin.limits)
  const { amber, red } = fuelLimit
  const step = (red - amber) / 4
  // Up through both levels, then down again, with time for each warning to clear.
  const path = [amber - step, amber + step, red + step, amber + step, amber - 3 * step]
  path.forEach((temperature, i) => {
    values.fuelCentrelineTemperature = temperature
    const nowMs = i * 3000
    expect(trackMargin(margin.getValue(), nowMs).level, `at ${temperature} K`).toBe(
      trackFuel(temperature, nowMs).level,
    )
  })
})

test('the decay heat row can move to the top after a SCRAM', () => {
  expect(plan.decayHeat?.definition.id).toBe('decayHeat')
  expect(plan.rows).toContain(plan.decayHeat)
})
