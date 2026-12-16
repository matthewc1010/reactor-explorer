import { describe, expect, test } from 'vitest'
import { REACTOR_DATA } from './reactors'
import { pwr } from './reactors/pwr'
import type { ReactorData, SliderControl, TextFact } from './types'
import { validateReactor } from './validate'

describe('every reactor with data', () => {
  test.each(Object.entries(REACTOR_DATA))('%s is valid', (id, data) => {
    expect(data.meta.id).toBe(id)
    expect(validateReactor(data)).toEqual([])
  })
})

test('the PWR has the five controls from section 6', () => {
  const inputs = pwr.controls.controls.map((control) => control.kind === 'slider' && control.input)
  expect(inputs).toEqual(['rodWithdrawal', 'boronPpm', 'coolantFlow', 'inletTemperatureK', 'load'])
})

test('a fact without a source must say that it is approximate', () => {
  // @ts-expect-error This fact has neither.
  const bad: TextFact = { text: '325 °C' }
  // @ts-expect-error An empty list is not a source.
  const empty: TextFact = { text: '325 °C', sourceIds: [] }
  const good: TextFact[] = [
    { text: '325 °C', sourceIds: ['iaea'] },
    { text: '325 °C', approximate: true },
  ]
  expect([bad, empty, ...good]).toHaveLength(4)
})

describe('the validator catches', () => {
  const { physics, controls, content } = pwr
  const rods = controls.controls[0] as SliderControl
  const withRods = (change: Partial<SliderControl>): ReactorData => ({
    ...pwr,
    controls: { ...controls, controls: [{ ...rods, ...change }, ...controls.controls.slice(1)] },
  })
  const withPhysics = (change: Partial<typeof physics>): ReactorData => ({
    ...pwr,
    physics: { ...physics, ...change },
  })
  const withContent = (change: Partial<typeof content>): ReactorData => ({
    ...pwr,
    content: { ...content, ...change },
  })
  const power = physics.limits[0]!
  const source = {
    id: 'a',
    title: 'A',
    publisher: 'A',
    url: 'https://example.com',
    checked: '2026-12-16',
  }

  test.each<[string, ReactorData, RegExp]>([
    [
      'a default that differs from the physics',
      withRods({ default: 60 }),
      /does not match the physics/,
    ],
    ['a default outside its range', withRods({ max: 50 }), /between min and max/],
    ['a default that is off its step', withRods({ step: 3 }), /not on a step/],
    ['a step of zero', withRods({ step: 0 }), /not on a step/],
    ['two controls for one input', withRods({ input: 'load', default: 100 }), /already in use/],
    [
      'a control the engine does not know',
      withRods({ input: 'failedHeatPipes' }),
      /no reference input/,
    ],
    [
      'positive Doppler feedback',
      withPhysics({ feedback: { ...physics.feedback, fuelPcmPerK: 1 } }),
      /must be negative/,
    ],
    [
      'void feedback with no boiling model',
      withPhysics({ feedback: { ...physics.feedback, voidPcmPerPercent: -100 } }),
      /needs thermal.boiling/,
    ],
    [
      'an outlet cooler than the inlet',
      withPhysics({ thermal: { ...physics.thermal, outletTemperatureK: 500 } }),
      /hotter than the inlet/,
    ],
    ['limits out of order', withPhysics({ limits: [{ ...power, red: 1 }] }), /not in order/],
    [
      'a limit with no message',
      withPhysics({ limits: [{ ...power, id: 'void' }] }),
      /limit "void": no message/,
    ],
    [
      'a limit on a hidden readout',
      withPhysics({ limits: [{ ...power, readout: 'voidFraction' }] }),
      /not shown to the user/,
    ],
    [
      'a step with no 3D part',
      withContent({ howItWorks: [{ title: 'x', body: 'x', componentId: 'nope' }] }),
      /no component "nope"/,
    ],
    [
      'a missing source',
      withContent({ keyIdeas: [{ title: 'x', body: 'x', sourceIds: ['nope'] }] }),
      /no source "nope"/,
    ],
    ['an unused source', withContent({ sources: [source] }), /source "a" is not used/],
    [
      'an em dash',
      withContent({ strengths: [`Cheap ${String.fromCharCode(0x2014)} and simple`] }),
      /em dash/,
    ],
  ])('%s', (_name, data, message) => {
    expect(validateReactor(data).join('\n')).toMatch(message)
  })
})
