import { describe, expect, test } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { LimitParams, ReadoutId, ScramState } from '../data/types'
import { limitLevel, limitsOf, trackLimit, trackPlantStatus, trackReadout } from './status'

const { limits } = pwr.physics
const { limitMessages } = pwr.controls
const high: LimitParams = {
  id: 'power',
  readout: 'thermalPowerFraction',
  direction: 'above',
  amber: 1.05,
  red: 1.1,
}
const low: LimitParams = { ...high, direction: 'below', amber: 0.5, red: 0.2 }

describe('the level of one value', () => {
  test.each([
    [1.05, 'normal'],
    [1.06, 'amber'],
    [1.1, 'amber'],
    [1.11, 'red'],
  ])('above: %s is %s', (value, level) => expect(limitLevel(value, high)).toBe(level))

  test.each([
    [0.5, 'normal'],
    [0.49, 'amber'],
    [0.19, 'red'],
    [-3, 'red'],
  ])('below: %s is %s', (value, level) => expect(limitLevel(value, low)).toBe(level))

  test.each([undefined, NaN, Infinity, -Infinity])('%s is missing, and not normal', (value) => {
    expect(limitLevel(value, high)).toBeNull()
    expect(limitLevel(value, low)).toBeNull()
  })
})

describe('a warning over time', () => {
  test('starts at once, and does not flicker while the value hovers at the limit', () => {
    const track = trackLimit(high)
    const levels = new Set<string>()
    // 1.05 plus or minus 0.01, back inside for half a second at a time
    for (let ms = 0; ms < 20_000; ms += 100)
      levels.add(track(Math.floor(ms / 500) % 2 === 0 ? 1.06 : 1.04, ms))
    expect([...levels]).toEqual(['amber'])
  })

  test('clears after two seconds inside the limit', () => {
    const track = trackLimit(high)
    track(1.06, 0)
    expect(track(1.04, 1000)).toBe('amber')
    expect(track(1.04, 2900)).toBe('amber')
    expect(track(1.04, 3000)).toBe('normal')
  })

  test('clears at once when the value is well inside', () => {
    const track = trackLimit(high)
    track(1.2, 0)
    expect(track(1.0, 100)).toBe('normal')
    const trackLow = trackLimit(low)
    trackLow(0.1, 0)
    expect(trackLow(0.9, 100)).toBe('normal')
  })

  test('red falls to amber in the same way', () => {
    const track = trackLimit(high)
    track(1.11, 0)
    expect(track(1.09, 100)).toBe('red')
    expect(track(1.09, 2100)).toBe('amber')
  })

  test('red falling to just under the amber line shows amber, not normal and back', () => {
    const track = trackLimit(high)
    track(1.2, 0)
    // Well clear of red, but only just inside amber.
    expect(track(1.04, 100)).toBe('amber')
    expect(track(1.051, 200)).toBe('amber')
    expect(track(1.04, 300)).toBe('amber')
    // The amber warning then clears on its own rule: two seconds inside, counted from 300 ms.
    expect(track(1.04, 2200)).toBe('amber')
    expect(track(1.04, 2300)).toBe('normal')
  })

  test('the same for a limit below', () => {
    const track = trackLimit(low)
    track(0.1, 0)
    expect(track(0.52, 100)).toBe('amber')
    expect(track(0.52, 2200)).toBe('normal')
  })

  test('stays while the value is missing', () => {
    const track = trackLimit(high)
    track(1.2, 0)
    expect(track(NaN, 5000)).toBe('red')
  })
})

describe('a readout', () => {
  const definition = { id: 'coolantOutletTemperature', unit: '°C', decimals: 0 } as const
  const both: readonly LimitParams[] = [
    { ...high, readout: definition.id, amber: 600, red: 610 },
    { ...high, readout: definition.id, direction: 'below', amber: 550, red: 540 },
  ]

  test('the word follows a jump from too high to too low', () => {
    const track = trackReadout(definition, both)
    expect(track(605, 0)).toMatchObject({ level: 'amber', levelText: 'High' })
    expect(track(545, 100)).toMatchObject({ level: 'amber', levelText: 'Low' })
    expect(track(530, 200)).toMatchObject({ level: 'red', levelText: 'Too low' })
    expect(track(575, 300)).toMatchObject({ level: 'normal', levelText: '' })
  })

  test.each([undefined, NaN, Infinity])('%s says "No data" with no warning beside it', (value) => {
    const track = trackReadout(definition, both)
    track(650, 0)
    expect(track(value, 100)).toEqual({
      text: 'No data',
      isNumber: false,
      level: 'normal',
      levelText: '',
    })
  })
})

describe('the plant status', () => {
  /** A value for each level of a PWR limit, from the data, so the tests follow its numbers. */
  const levelsOf = (id: LimitParams['id']) => {
    const limit = limits.find((each) => each.id === id)!
    const step = limit.red - limit.amber
    return {
      normal: limit.amber - step,
      amber: (limit.amber + limit.red) / 2,
      red: limit.red + step / 2,
      far: limit.red + 4 * step,
    }
  }
  const power = levelsOf('power')
  const boiling = levelsOf('boiling-margin')
  // Every PWR limit well inside its normal range.
  const fine: Partial<Record<ReadoutId, number>> = Object.fromEntries(
    limits.map((limit) => [limit.readout, levelsOf(limit.id).normal]),
  )
  const follow = () => {
    const track = trackPlantStatus(limits, limitMessages)
    return (
      readouts: Partial<Record<ReadoutId, number>>,
      nowMs = 0,
      scram: ScramState | null = null,
    ) => track({ scram, readouts: { ...fine, ...readouts } }, nowMs)
  }

  test('shows the worst limit, and normal when nothing is wrong', () => {
    const status = follow()
    expect(status({}).level).toBe('normal')
    expect(status({ thermalPowerFraction: power.amber, boilingMargin: boiling.red })).toEqual({
      level: 'red',
      message: limitMessages['boiling-margin']!.red,
    })
  })

  test('keeps the same object until something changes', () => {
    const status = follow()
    const first = status({ thermalPowerFraction: power.amber }, 0)
    expect(status({ thermalPowerFraction: power.amber * 1.001 }, 100)).toBe(first)
    expect(status({ thermalPowerFraction: power.far }, 200)).not.toBe(first)
  })

  test.each([undefined, NaN, Infinity])('with %s it does not say that all is well', (value) => {
    const status = follow()
    expect(status({ fuelCentrelineTemperature: value })).toMatchObject({ level: 'unknown' })
    // A known warning matters more than a missing value.
    expect(status({ fuelCentrelineTemperature: value, boilingMargin: boiling.amber }).level).toBe(
      'amber',
    )
  })

  test('a SCRAM comes before any warning and gives its cause', () => {
    const status = (cause: ScramState['cause']) =>
      follow()({ thermalPowerFraction: power.far }, 0, { atTimeS: 5, cause })
    expect(status('power')).toEqual({ level: 'scram', message: limitMessages.power!.scram })
    expect(status('manual').message).toContain('You shut the reactor down')
    // This reactor has no words for a void limit, so a general sentence is used.
    expect(status('void').message).toContain('a limit was crossed')
  })

  test('low coolant flow warns, then names itself as the cause of the SCRAM', () => {
    const flow = levelsOf('coolant-flow')
    const messages = limitMessages['coolant-flow']!
    const status = follow()
    expect(status({}, 0).level).toBe('normal')
    expect(status({ coolantFlow: flow.amber }, 100)).toEqual({
      level: 'amber',
      message: messages.amber,
    })
    expect(status({ coolantFlow: flow.red }, 200)).toEqual({ level: 'red', message: messages.red })
    expect(status({ coolantFlow: flow.far }, 300, { atTimeS: 1, cause: 'coolant-flow' })).toEqual({
      level: 'scram',
      message: messages.scram,
    })
  })
})

test('limitsOf finds the limits of one readout', () => {
  expect(limitsOf(limits, 'boilingMargin').map(({ id }) => id)).toEqual(['boiling-margin'])
})
