import { describe, expect, test } from 'vitest'
import { REACTOR_DATA } from './reactors'
import { pwr } from './reactors/pwr'
import type {
  CoolantLoopParams,
  ReactorData,
  ReactorPhysics,
  SliderControl,
  TextFact,
  ThermalParams,
} from './types'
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

const { physics, controls, content } = pwr
const { thermal } = physics
const loop = thermal.cooling as CoolantLoopParams
const rods = controls.controls[0] as SliderControl
const power = physics.limits[0]!
const powerReadout = controls.readouts[0]!
const source = {
  id: 'a',
  title: 'A',
  publisher: 'A',
  url: 'https://example.com',
  checked: '2026-12-16',
}

const withRods = (change: Partial<SliderControl>): ReactorData => ({
  ...pwr,
  controls: { ...controls, controls: [{ ...rods, ...change }, ...controls.controls.slice(1)] },
})
const withPhysics = (change: Partial<ReactorPhysics>): ReactorData => ({
  ...pwr,
  physics: { ...physics, ...change },
})
const withThermal = (change: Partial<ThermalParams>) =>
  withPhysics({ thermal: { ...thermal, ...change } })
const withLoop = (change: Partial<CoolantLoopParams>) =>
  withThermal({ cooling: { ...loop, ...change } })
const withInput = (change: ReactorPhysics['referenceInputs']) =>
  withPhysics({ referenceInputs: { ...physics.referenceInputs, ...change } })
const withContent = (change: Partial<typeof content>): ReactorData => ({
  ...pwr,
  content: { ...content, ...change },
})
const withReadout = (change: Partial<typeof powerReadout>): ReactorData => ({
  ...pwr,
  controls: { ...controls, readouts: [...controls.readouts, { ...powerReadout, ...change }] },
})

describe('the types and the validator accept other designs', () => {
  /** A design with rods only, so that each case shows just its own heat path. */
  const design = (
    newThermal: ThermalParams,
    change: Partial<ReactorPhysics> = {},
    readouts: ReactorData['controls']['readouts'] = [powerReadout],
  ): ReactorData => ({
    ...pwr,
    physics: {
      ...physics,
      feedback: { fuelPcmPerK: -2, coolantPcmPerK: -1 },
      limits: [],
      inputRatesPerS: { rodWithdrawal: 0.02 },
      referenceInputs: { rodWithdrawal: physics.referenceInputs.rodWithdrawal },
      thermal: newThermal,
      ...change,
    },
    controls: { controls: [rods], readouts, limitMessages: {} },
  })

  test('boiling core with void feedback', () => {
    const boilingLoop: CoolantLoopParams = {
      ...loop,
      inletTemperatureK: 551,
      outletTemperatureK: 560,
      saturationTemperatureK: 560,
      boiling: { latentHeatJPerKg: 1.5e6, voidFraction: 0.4, exitQuality: 0.14 },
    }
    const data = design(
      { ...thermal, cooling: boilingLoop, sinkTemperatureK: 310 },
      { feedback: { fuelPcmPerK: -2, coolantPcmPerK: -1, voidPcmPerPercent: -100 } },
      [{ ...powerReadout, id: 'voidFraction', unit: '%' }],
    )
    expect(validateReactor(data)).toEqual([])
  })

  test('liquid fuel', () => {
    const data = design(
      {
        ratedPowerW: 1e9,
        fuel: { kind: 'liquid', coreTransitTimeS: 8 },
        cooling: {
          kind: 'loop',
          inletTemperatureK: 900,
          outletTemperatureK: 973,
          freezingTemperatureK: 732,
          specificHeatJPerKgK: 1900,
          coreHeatCapacityJPerK: 1e8,
          loopTimeS: 9,
          flow: {
            mode: 'pumped',
            pumpTimeConstantS: 5,
            pressureLossPa: 5e5,
            heightM: 4,
            densityDifferenceKgPerM3: 40,
          },
        },
        sinkTemperatureK: 820,
      },
      { actions: ['freeze-plug'] },
      [{ ...powerReadout, id: 'freezingMargin', unit: 'Δ°C' }],
    )
    expect(validateReactor(data)).toEqual([])
  })

  test('solid core with heat pipes and drums', () => {
    const data = design(
      {
        ratedPowerW: 5e6,
        fuel: { kind: 'solid', temperatureK: 1050, heatCapacityJPerK: 2e6, centrelineFactor: 1.3 },
        cooling: {
          kind: 'heat-pipes',
          count: 1000,
          temperatureK: 950,
          heatCapacityJPerK: 2e5,
          maxPowerPerPipeW: 8000,
        },
        sinkTemperatureK: 900,
      },
      { referenceInputs: { rodWithdrawal: 0.5, failedHeatPipes: 0, load: 1 } },
      [{ ...powerReadout, id: 'heatPipeLoad', unit: '%' }],
    )
    const drums: SliderControl = { ...rods, unit: '°', max: 180, default: 90 }
    expect(validateReactor({ ...data, controls: { ...data.controls, controls: [drums] } })).toEqual(
      [],
    )
  })

  test('natural circulation', () => {
    const data = design({
      ...thermal,
      cooling: { ...loop, flow: { mode: 'natural', heightM: 8, densityDifferenceKgPerM3: 100 } },
    })
    expect(validateReactor(data)).toEqual([])
  })

  test('two reactors with separate rods', () => {
    const data = design(thermal, { unitCount: 2 })
    const both: SliderControl[] = [
      { ...rods, unitIndex: 0 },
      { ...rods, unitIndex: 1 },
    ]
    expect(validateReactor({ ...data, controls: { ...data.controls, controls: both } })).toEqual([])
  })
})

describe('the validator catches', () => {
  test.each<[string, ReactorData, RegExp]>([
    // Controls
    [
      'a default that differs from the physics',
      withRods({ default: 60 }),
      /does not match the phys/,
    ],
    ['a default outside its range', withRods({ max: 50 }), /between min and max/],
    ['a default that is off its step', withRods({ step: 3 }), /not on a step/],
    ['a step of zero', withRods({ step: 0 }), /not on a step/],
    ['a default that is not a number', withRods({ default: NaN }), /default is not a number/],
    ['rods past fully out', withRods({ max: 250 }), /past fully in or fully out/],
    ['two controls for one input', withRods({ input: 'load', default: 100 }), /already in use/],
    ['an input the engine lacks', withRods({ input: 'failedHeatPipes' }), /no reference input/],
    ['the wrong unit on a control', withRods({ unit: 'ppm' }), /"ppm" is the wrong unit/],
    ['a second reactor that is not there', withRods({ unitIndex: 1 }), /only one reactor/],
    [
      'a demonstration the physics lacks',
      {
        ...pwr,
        controls: {
          ...controls,
          controls: [
            ...controls.controls,
            { kind: 'action', action: 'freeze-plug', behaviour: 'toggle', label: 'x', help: 'x' },
          ],
        },
      },
      /no action "freeze-plug"/,
    ],
    // Readouts
    ['a margin in °C', withReadout({ id: 'freezingMargin', unit: '°C' }), /is the wrong unit/],
    ['a readout with no data behind it', withReadout({ id: 'voidFraction' }), /nothing to work it/],
    ['a readout listed twice', withReadout({}), /listed twice/],
    // Neutronics
    [
      'beta in pcm',
      withPhysics({ kinetics: { ...physics.kinetics, beta: [21, 142, 127, 257, 75, 27] } }),
      /total beta/,
    ],
    [
      'positive Doppler feedback',
      withPhysics({ feedback: { ...physics.feedback, fuelPcmPerK: 1 } }),
      /must be negative/,
    ],
    [
      'void feedback with no boiling',
      withPhysics({ feedback: { ...physics.feedback, voidPcmPerPercent: -100 } }),
      /needs a boiling loop/,
    ],
    // Heat path
    ['power in MW', withThermal({ ratedPowerW: 3400 }), /rated power must be in W/],
    ['a temperature in °C', withThermal({ sinkTemperatureK: 180 }), /not a sensible temperature/],
    ['a sink that is too hot', withThermal({ sinkTemperatureK: 600 }), /sink must be cooler/],
    [
      'an outlet cooler than the inlet',
      withLoop({ outletTemperatureK: 500 }),
      /hotter than the in/,
    ],
    ['zero specific heat', withLoop({ specificHeatJPerKgK: 0 }), /specific heat must be above 0/],
    ['pressure in MPa', withLoop({ pressurePa: 15.5 }), /pressure must be in Pa/],
    ['water that already boils', withLoop({ saturationTemperatureK: 590 }), /already boiling/],
    ['coolant that is frozen', withLoop({ freezingTemperatureK: 600 }), /already frozen/],
    [
      'a boiling core not at saturation',
      withLoop({ boiling: { latentHeatJPerKg: 1e6, voidFraction: 0.4, exitQuality: 0.1 } }),
      /leaves at the saturation temperature/,
    ],
    [
      'pumps on a natural circulation design',
      withLoop({ flow: { mode: 'natural', heightM: 8, densityDifferenceKgPerM3: 100 } }),
      /has no coolant flow input/,
    ],
    [
      'two different inlet values',
      withInput({ inletTemperatureK: 560 }),
      /does not match the loop/,
    ],
    ['a reference load below 1', withInput({ load: 0.5 }), /"load" must be 1/],
    ['a reference flow below 1', withInput({ coolantFlow: 0.8 }), /"coolantFlow" must be 1/],
    [
      'an input rate of zero',
      withPhysics({ inputRatesPerS: { rodWithdrawal: 0 } }),
      /input rate of "rodWithdrawal" must be above 0/,
    ],
    // Limits
    ['limits out of order', withPhysics({ limits: [{ ...power, red: 1 }] }), /not in order/],
    ['a limit listed twice', withPhysics({ limits: [power, power] }), /"power" is listed twice/],
    [
      'a limit already crossed',
      withPhysics({ limits: [{ ...power, amber: 0.9 }] }),
      /already crossed at the reference point/,
    ],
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
    // Content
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
    ['a bad link', withContent({ sources: [{ ...source, url: 'https://' }] }), /full https link/],
    [
      'a date that does not exist',
      withContent({ sources: [{ ...source, checked: '2026-02-30' }] }),
      /source "a": bad date/,
    ],
    [
      'a fact whose text and value differ',
      withContent({
        facts: {
          ...content.facts,
          sizeMWe: { text: 'About 1,140', value: 114, approximate: true },
        },
      }),
      /"sizeMWe": the value 114 does not match/,
    ],
    [
      'an em dash',
      withContent({ strengths: [`Cheap ${String.fromCharCode(0x2014)} and simple`] }),
      /em dash/,
    ],
  ])('%s', (_name, data, message) => {
    expect(validateReactor(data).join('\n')).toMatch(message)
  })
})
