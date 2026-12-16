import { expect, test } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { LimitParams } from '../data/types'
import { limitLevel, limitsOf, plantStatus, readoutLevel } from './status'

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

test.each([
  [1.05, 'normal'],
  [1.06, 'amber'],
  [1.1, 'amber'],
  [1.11, 'red'],
  [undefined, 'normal'],
])('above: %s is %s', (value, level) => {
  expect(limitLevel(value, high)).toBe(level)
})

test.each([
  [0.5, 'normal'],
  [0.49, 'amber'],
  [0.19, 'red'],
  [-3, 'red'],
])('below: %s is %s', (value, level) => {
  expect(limitLevel(value, low)).toBe(level)
})

test('a readout with two limits shows the worst one and its direction', () => {
  expect(readoutLevel(0.4, [high, low])).toEqual({ level: 'amber', direction: 'below' })
  expect(readoutLevel(1.2, [low, high])).toEqual({ level: 'red', direction: 'above' })
  expect(readoutLevel(1, []).level).toBe('normal')
})

test('limitsOf finds the limits of one readout', () => {
  expect(limitsOf(limits, 'boilingMargin').map(({ id }) => id)).toEqual(['boiling-margin'])
})

test('the banner shows the worst limit, and normal when nothing is wrong', () => {
  const status = (readouts: object) => plantStatus({ scram: null, readouts }, limits, limitMessages)
  expect(status({}).level).toBe('normal')
  expect(status({ thermalPowerFraction: 1.06, boilingMargin: 3 })).toEqual({
    level: 'red',
    message: limitMessages['boiling-margin']!.red,
  })
})

test('a SCRAM comes before any warning and gives its cause', () => {
  const status = (cause: 'manual' | 'power' | 'void') =>
    plantStatus(
      { scram: { atTimeS: 5, cause }, readouts: { thermalPowerFraction: 2 } },
      limits,
      limitMessages,
    )
  expect(status('power')).toEqual({ level: 'scram', message: limitMessages.power!.scram })
  expect(status('manual').message).toContain('You shut the reactor down')
  // This reactor has no words for a void limit, so a general sentence is used.
  expect(status('void').message).toContain('a limit was crossed')
})
