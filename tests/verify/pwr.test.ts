/**
 * Independent tests for step 2.1, the PWR physics parameters. Written from the 2.1 criteria in
 * ROADMAP.md, docs/SPEC.md sections 6 and 7, the types in src/data/types.ts and the public engine
 * exports, before the 2.1 data was read.
 *
 * Every value under test is read from the PWR data at run time: the reference point, the slider
 * ranges, the limits and (after 2.1) the safe input ranges. Nothing about the 2.1 numbers is fixed
 * here, except a wide band from published figures for a large four-loop PWR, as an independent check
 * that the data describes that kind of plant:
 *   - Thermal power about 3400 MWt (the 2.1 criterion). Bands: +-10%.
 *   - Core inlet and outlet: the Westinghouse Technology Systems Manual, section 1.2, figures 1.2-3 to
 *     1.2-5 (US NRC, ML11223A195), shows three temperature programs at full power: cold leg 527, 556
 *     and 570 F (275, 291 and 299 C), hot leg 588, 617 and 630 F (309, 325 and 332 C). Bands: inlet
 *     275 to 300 C, outlet 305 to 335 C.
 *   - Primary pressure 2250 psia = 15.51 MPa (same manual, and most PWR texts). Band: 15.0 to 16.0 MPa.
 *   - Net efficiency about 33 to 34% for a large PWR (approximate). Band: 30% to 37%.
 *   - Fuel centreline at average power: approximate band 700 to 2000 C. UO2 melts near 2800 C, and the
 *     hottest pellet in the core runs well under that.
 *
 * Gates (see `neutronSourceField.ts`): tests that need the 2.1 data, such as the safe ranges or the low
 * flow trip, are skipped until `STEPS.pwrDataDone` is true. Tests that need the 2.0 source too also wait
 * for `STEPS.engineHasSource`. The rest run now against the stub, and must keep passing after 2.1.
 *
 * SAFE RANGES: the criterion says the file documents, for each input, the range over which the reactor
 * settles without a trip. A test can only read that if it is exported. These tests expect an export
 * named in `SAFE_RANGES_EXPORT` from `src/data/reactors/pwr/physics.ts`, mapping each input id to
 * `{ min, max }` or `[min, max]` in engine units. If 2.1 names it differently, change that one constant.
 *
 * Expected values worked out by hand for the stub, as a check on the method (the tests use the data):
 *   - Fuel centreline at the reference point: average coolant (565.15 + 599.15) / 2 = 582.15 K, plus
 *     2.2 x (900 - 582.15) = 1281.4 K = 1008 C.
 *   - Efficiency: min(0.36, 0.68 x (1 - 303.15 / 599.15)) = 0.33594.
 *   - Way-Wigner after one year at power (T = 3.15e7 s): 10 s 0.03728, 100 s 0.02284, 1000 s 0.01368.
 *   - Rods out by 0.05 on the stub: about +100 pcm, and feedback of about -1500 pcm per unit of power
 *     (fuel -2.5 x 318 K, coolant -30 x 24 K) holds power near 107%, under the 118% trip.
 */
import { describe, expect, test } from 'vitest'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import * as pwrPhysicsModule from '../../src/data/reactors/pwr/physics'
import physicsFileText from '../../src/data/reactors/pwr/physics.ts?raw'
import type {
  CoolantLoopParams,
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  SolidFuelParams,
} from '../../src/data/types'
import { toDisplay } from '../../src/data/units'
import { createEngine, FIXED_STEP_S } from '../../src/physics/engine'
import { SOURCE_FIELD, STEPS } from './neutronSourceField'
import { restartTests } from './restartSuite'
import { defaultsOf, nonFinite, read, run, slidersOf, sourceOf, wayWigner } from './theory'

/** The export in the PWR physics file that holds the safe input ranges. */
const SAFE_RANGES_EXPORT = 'safeInputRanges'

const data = pwrData
const pwr = data.physics
const controls = data.controls
const sliders = slidersOf(controls)
const defaults = defaultsOf(controls)
const dataDone = STEPS.pwrDataDone

function loop(): CoolantLoopParams {
  if (pwr.thermal.cooling.kind !== 'loop') throw new Error('the PWR needs a coolant loop')
  return pwr.thermal.cooling
}

function fuel(): SolidFuelParams {
  if (pwr.thermal.fuel.kind !== 'solid') throw new Error('the PWR needs solid fuel')
  return pwr.thermal.fuel
}

/** The values the file gives for the reference point, which the engine must hold at the defaults. */
function typical() {
  const c = loop()
  const f = fuel()
  const averageK = (c.inletTemperatureK + c.outletTemperatureK) / 2
  const { carnotFraction, maxEfficiency, coldTemperatureK } = pwr.power
  return {
    inletK: c.inletTemperatureK,
    outletK: c.outletTemperatureK,
    centrelineK: averageK + f.centrelineFactor * (f.temperatureK - averageK),
    pressurePa: c.pressurePa,
    efficiency: Math.min(
      maxEfficiency,
      carnotFraction * (1 - coldTemperatureK / c.outletTemperatureK),
    ),
  }
}

const celsius = (k: number) => toDisplay(k, '°C')

interface Range {
  readonly min: number
  readonly max: number
}

function safeRange(input: EngineInputId): Range {
  const exportsOf: Readonly<Record<string, unknown>> = pwrPhysicsModule
  const table = exportsOf[SAFE_RANGES_EXPORT]
  if (typeof table !== 'object' || table === null) {
    throw new Error(`src/data/reactors/pwr/physics.ts has no export "${SAFE_RANGES_EXPORT}"`)
  }
  const entry: unknown = (table as Readonly<Record<string, unknown>>)[input]
  if (Array.isArray(entry) && entry.length === 2) {
    const [min, max] = entry as unknown[]
    if (typeof min === 'number' && typeof max === 'number') return { min, max }
  }
  if (typeof entry === 'object' && entry !== null) {
    const { min, max } = entry as { min?: unknown; max?: unknown }
    if (typeof min === 'number' && typeof max === 'number') return { min, max }
  }
  throw new Error(`no safe range for "${input}" in "${SAFE_RANGES_EXPORT}"`)
}

/** Run with one input changed and watch it: trips, NaN, peak and the last two minutes. */
function moveAlone(input: EngineInputId, value: number, seconds = 1200) {
  const engine = createEngine(pwr)
  const start = engine.snapshot()
  const inputs: EngineInputs = { ...defaults, [input]: value }
  const bad: string[] = []
  let peak = 0
  const before = run(engine, seconds - 120, inputs, (s) => {
    bad.push(...nonFinite(s))
    peak = Math.max(peak, read(s, 'thermalPowerFraction'))
  })
  const end = run(engine, 120, inputs, (s) => {
    bad.push(...nonFinite(s))
    peak = Math.max(peak, read(s, 'thermalPowerFraction'))
  })
  return { start, before, end, bad, peak }
}

const power = (s: EngineSnapshot) => read(s, 'thermalPowerFraction')
const outlet = (s: EngineSnapshot) => read(s, 'coolantOutletTemperature')

/** Settled: power moved under 0.2% of rated and the outlet under 0.2 K in the last two minutes. */
function expectSettled(before: EngineSnapshot, end: EngineSnapshot, label: string) {
  expect(Math.abs(power(end) - power(before)), `${label}: power still moving`).toBeLessThan(0.002)
  expect(Math.abs(outlet(end) - outlet(before)), `${label}: outlet still moving`).toBeLessThan(0.2)
}

/**
 * The direction each input must move things, from the 2.1 criterion and section 7. `up` is the effect
 * of raising the input. Rods out and less boron add reactivity. A hotter inlet adds negative coolant
 * feedback. More load takes more heat, cools the water and so adds reactivity. More flow lowers the
 * outlet temperature.
 */
const EFFECTS: Partial<Record<EngineInputId, { readout: 'power' | 'outlet'; up: 1 | -1 }>> = {
  rodWithdrawal: { readout: 'power', up: 1 },
  boronPpm: { readout: 'power', up: -1 },
  inletTemperatureK: { readout: 'power', up: -1 },
  load: { readout: 'power', up: 1 },
  coolantFlow: { readout: 'outlet', up: -1 },
}

function expectDirection(input: EngineInputId, value: number, end: EngineSnapshot) {
  const effect = EFFECTS[input]
  const base = pwr.referenceInputs[input]
  if (!effect || base === undefined || Math.abs(value - base) < 1e-9) return
  const sign = Math.sign(value - base) * effect.up
  const change =
    effect.readout === 'power' ? power(end) - 1 : outlet(end) - loop().outletTemperatureK
  const label = `${input} ${base} -> ${value}: ${effect.readout} changed by ${change}`
  // At least 0.1% of power, or 0.1 K at the outlet, in the right direction.
  const least = effect.readout === 'power' ? 0.001 : 0.1
  expect(change * sign, label).toBeGreaterThan(least)
}

describe('2.1 criterion 1: a generic large four-loop PWR of about 3400 MWt', () => {
  test('rated thermal power is about 3400 MWt (within 10%)', () => {
    expect(pwr.thermal.ratedPowerW).toBeGreaterThan(3060e6)
    expect(pwr.thermal.ratedPowerW).toBeLessThan(3740e6)
  })

  test('the reference point sits inside the published bands for a four-loop PWR', () => {
    const t = typical()
    expect(celsius(t.inletK)).toBeGreaterThanOrEqual(275)
    expect(celsius(t.inletK)).toBeLessThanOrEqual(300)
    expect(celsius(t.outletK)).toBeGreaterThanOrEqual(305)
    expect(celsius(t.outletK)).toBeLessThanOrEqual(335)
    expect(t.pressurePa ?? 0).toBeGreaterThanOrEqual(15.0e6)
    expect(t.pressurePa ?? 0).toBeLessThanOrEqual(16.0e6)
    expect(t.efficiency).toBeGreaterThanOrEqual(0.3)
    expect(t.efficiency).toBeLessThanOrEqual(0.37)
    expect(celsius(t.centrelineK)).toBeGreaterThanOrEqual(700)
    expect(celsius(t.centrelineK)).toBeLessThanOrEqual(2000)
    // Below boiling at the outlet, as a PWR must be.
    expect(loop().saturationTemperatureK ?? 0).toBeGreaterThan(t.outletK)
  })

  test('the delayed neutron data is for U-235 thermal fission (beta 0.6% to 0.75%)', () => {
    const beta = pwr.kinetics.beta.reduce((a, b) => a + b, 0)
    expect(beta).toBeGreaterThan(0.006)
    expect(beta).toBeLessThan(0.0075)
    // A light water core: generation time of order 1e-5 to 1e-4 s.
    expect(pwr.kinetics.promptGenerationTimeS).toBeGreaterThanOrEqual(1e-5)
    expect(pwr.kinetics.promptGenerationTimeS).toBeLessThanOrEqual(1e-4)
    expect(pwr.feedback.fuelPcmPerK).toBeLessThan(0)
    expect(pwr.feedback.coolantPcmPerK).toBeLessThan(0)
    expect(pwr.feedback.linearPcm?.boronPpm ?? 0).toBeLessThan(0)
  })

  test.skipIf(!dataDone)('the stub note is gone from the PWR physics file (waits for 2.1)', () => {
    expect(physicsFileText).not.toMatch(/stub/i)
  })
})

describe('2.1 criterion 2: steady state at the default inputs', () => {
  test('the slider defaults are the reference inputs', () => {
    for (const slider of sliders) {
      const reference = pwr.referenceInputs[slider.input]
      expect(reference, slider.input).toBeDefined()
      expect(Math.abs(slider.default - (reference ?? NaN)), slider.input).toBeLessThan(1e-6)
    }
  })

  test('power drifts under 1% in 10 minutes, with no trip', () => {
    const engine = createEngine(pwr)
    let worst = 0
    const bad: string[] = []
    const end = run(engine, 600, defaults, (s) => {
      bad.push(...nonFinite(s))
      worst = Math.max(worst, Math.abs(power(s) - 1), Math.abs(s.fissionFraction - 1))
    })
    expect(bad).toEqual([])
    expect(end.scram).toBeNull()
    expect(worst).toBeLessThan(0.01)
    expect(end.timeS).toBeCloseTo(600, 6)
  })

  test('heat in equals heat removed within 1%, and P = m cp dT within 1%', () => {
    const end = run(createEngine(pwr), 600, defaults)
    const made = power(end)
    expect(Math.abs(end.turbineFlowFraction / made - 1)).toBeLessThan(0.01)
    // Rated mass flow = rated power / (cp x rated rise), so as fractions of rated:
    // carried = flow x (outlet - inlet) / rated rise.
    const c = loop()
    const carried =
      (read(end, 'coolantFlow') * (outlet(end) - read(end, 'coolantInletTemperature'))) /
      (c.outletTemperatureK - c.inletTemperatureK)
    expect(Math.abs(carried / made - 1)).toBeLessThan(0.01)
    // In watts, the same thing: m cp dT against the thermal power readout.
    const massFlow =
      (pwr.thermal.ratedPowerW /
        (c.specificHeatJPerKgK * (c.outletTemperatureK - c.inletTemperatureK))) *
      read(end, 'coolantFlow')
    const mcpdT =
      massFlow * c.specificHeatJPerKgK * (outlet(end) - read(end, 'coolantInletTemperature'))
    expect(Math.abs(mcpdT / read(end, 'thermalPower') - 1)).toBeLessThan(0.01)
  })

  test('inlet, outlet, fuel centreline, pressure and efficiency are within 5% of the typical values', () => {
    const end = run(createEngine(pwr), 600, defaults)
    const t = typical()
    // Temperatures compared in degrees C, which is the stricter reading of 5%.
    const pairs: [string, number, number][] = [
      ['inlet', celsius(read(end, 'coolantInletTemperature')), celsius(t.inletK)],
      ['outlet', celsius(outlet(end)), celsius(t.outletK)],
      ['centreline', celsius(read(end, 'fuelCentrelineTemperature')), celsius(t.centrelineK)],
      ['pressure', read(end, 'pressure'), t.pressurePa ?? NaN],
      ['efficiency', read(end, 'efficiency'), t.efficiency],
    ]
    for (const [name, got, want] of pairs) {
      expect(Math.abs(got / want - 1), `${name}: ${got} against ${want}`).toBeLessThan(0.05)
    }
  })
})

describe('2.1 criterion 3: SCRAM from full power', () => {
  test('fission under 10% within 5 s, total heat under 10% within 10 s, decay heat on Way-Wigner', () => {
    const engine = createEngine(pwr)
    run(engine, 60, defaults)
    const t0 = engine.snapshot().timeS
    engine.scram('manual')
    let fissionBelow: number | null = null
    let heatBelow: number | null = null
    let fissionPeakAfter = 0
    const decayAt: Record<number, number> = {}
    const marks = [10, 100, 1000]
    const steps = Math.round(1000 / FIXED_STEP_S)
    const bad: string[] = []
    for (let i = 1; i <= steps; i++) {
      engine.step(FIXED_STEP_S, defaults)
      if (i % 10 !== 0) continue
      const s = engine.snapshot()
      const t = s.timeS - t0
      bad.push(...nonFinite(s))
      if (fissionBelow === null && s.fissionFraction < 0.1) fissionBelow = t
      if (heatBelow === null && power(s) < 0.1) heatBelow = t
      if (fissionBelow !== null && t > 5)
        fissionPeakAfter = Math.max(fissionPeakAfter, s.fissionFraction)
      for (const mark of marks) {
        if (decayAt[mark] === undefined && t >= mark - 1e-9) {
          decayAt[mark] = read(s, 'decayHeat') / pwr.thermal.ratedPowerW
        }
      }
    }
    expect(bad).toEqual([])
    expect(fissionBelow ?? Infinity).toBeLessThanOrEqual(5)
    expect(heatBelow ?? Infinity).toBeLessThanOrEqual(10)
    // Stays down: no rise back above 10% later.
    expect(fissionPeakAfter).toBeLessThan(0.1)
    for (const mark of marks) {
      const expected = wayWigner(mark, pwr.operatingTimeS)
      const got = decayAt[mark] ?? NaN
      expect(Math.abs(got / expected - 1), `${mark} s: ${got} against ${expected}`).toBeLessThan(
        0.1,
      )
    }
  })
})

describe('2.1 criterion 4: each input moved alone settles in the right direction', () => {
  /** Small moves that any large PWR must take without a trip. Engine units. */
  const SMALL: [EngineInputId, number][] = [
    ['rodWithdrawal', 0.05],
    ['rodWithdrawal', -0.05],
    ['boronPpm', 20],
    ['boronPpm', -20],
    ['inletTemperatureK', 2],
    ['inletTemperatureK', -2],
    ['load', -0.1],
  ]

  /**
   * Less flow, with the load held, spreads the same heat over less water, so the core temperature rise
   * grows by 1 / flow and the outlet rises by about half of the extra rise: for 90% flow and a 34 K rise,
   * (34 / 0.9 - 34) / 2 = 1.9 K. The test asks only for 0.1 K, enough to show on a readout with one
   * decimal place. The stub gives 0.07 K, because its power falls 4% with the flow, so this waits for
   * the 2.1 data.
   */
  const FLOW: [EngineInputId, number][] = [
    ['coolantFlow', -0.1],
    ['coolantFlow', 0.05],
  ]

  const checkMove = (input: EngineInputId, delta: number) => {
    const slider = sliders.find((s) => s.input === input)
    expect(slider, `no slider for ${input}`).toBeDefined()
    if (!slider) return
    const value = Math.min(slider.max, Math.max(slider.min, slider.default + delta))
    const { before, end, bad } = moveAlone(input, value)
    expect(bad).toEqual([])
    expect(end.scram).toBeNull()
    expectSettled(before, end, input)
    expectDirection(input, value, end)
  }

  test.each(SMALL)('%s moved by %d from the default', checkMove)

  test.skipIf(!dataDone).each(FLOW)(
    '%s moved by %d from the default moves the outlet the right way (waits for 2.1)',
    checkMove,
  )

  test('rods out: power rises, then Doppler stops the rise', () => {
    const slider = sliders.find((s) => s.input === 'rodWithdrawal')
    if (!slider) throw new Error('no rod slider')
    const value = Math.min(slider.max, slider.default + 0.05)
    const { start, before, end, bad, peak } = moveAlone('rodWithdrawal', value)
    expect(bad).toEqual([])
    expect(end.scram).toBeNull()
    expect(power(end)).toBeGreaterThan(1.001)
    // Feedback balances the rods: total reactivity is back near zero, with the fuel part negative.
    expect(Math.abs(end.reactivityPcm.total)).toBeLessThan(2)
    expect(end.reactivityPcm.rods).toBeGreaterThan(start.reactivityPcm.rods)
    expect(end.reactivityPcm.fuel).toBeLessThan(start.reactivityPcm.fuel)
    expect(read(end, 'fuelTemperature')).toBeGreaterThan(read(start, 'fuelTemperature'))
    expectSettled(before, end, 'rods out')
    // No runaway: any overshoot above the settled power is smaller than the settled rise itself.
    expect(peak - power(end)).toBeLessThan(power(end) - 1)
  })
})

describe('2.1 criterion 5: safe input ranges, with no NaN or infinite values', () => {
  const points = ['min', 'lower middle', 'upper middle', 'max'] as const
  const cases = sliders.flatMap((s) => points.map((p) => [s.input, p] as const))

  test.skipIf(!dataDone)(
    'each input has a safe range that holds the default (waits for 2.1)',
    () => {
      for (const slider of sliders) {
        const range = safeRange(slider.input)
        expect(range.min, slider.input).toBeLessThan(range.max)
        expect(slider.default, slider.input).toBeGreaterThanOrEqual(range.min)
        expect(slider.default, slider.input).toBeLessThanOrEqual(range.max)
      }
    },
  )

  test.skipIf(!dataDone).each(cases)(
    '%s at the %s of its safe range settles with no trip (waits for 2.1)',
    (input, point) => {
      const range = safeRange(input)
      const base = defaults[input] ?? NaN
      const value =
        point === 'min'
          ? range.min
          : point === 'max'
            ? range.max
            : point === 'lower middle'
              ? (range.min + base) / 2
              : (base + range.max) / 2
      const { before, end, bad } = moveAlone(input, value)
      expect(bad).toEqual([])
      expect(end.scram, `${input} = ${value} tripped`).toBeNull()
      expectSettled(before, end, `${input} = ${value}`)
      if (point === 'min' || point === 'max') expectDirection(input, value, end)
    },
  )

  test.each(
    sliders.flatMap((s) => [[s.input, 'min', s.min] as const, [s.input, 'max', s.max] as const]),
  )('%s at its slider %s (%d): no NaN or infinite values, trips allowed', (input, _end, value) => {
    const engine = createEngine(pwr)
    const bad: string[] = []
    run(engine, 900, { ...defaults, [input]: value }, (s) => bad.push(...nonFinite(s)), 0.1)
    expect(bad.slice(0, 5)).toEqual([])
  })
})

describe('2.1 criterion 6: a low coolant flow limit trips the reactor', () => {
  test.skipIf(!dataDone)(
    'pumps off with no SCRAM pressed: automatic SCRAM within 3 s, boiling margin above zero (waits for 2.1)',
    () => {
      const flowLimit = pwr.limits.find(
        (l) => l.readout === 'coolantFlow' && l.direction === 'below' && l.scram !== undefined,
      )
      expect(flowLimit, 'no low coolant flow limit with a SCRAM level').toBeDefined()
      const engine = createEngine(pwr)
      run(engine, 30, defaults)
      const t0 = engine.snapshot().timeS
      const inputs = { ...defaults, coolantFlow: 0 }
      let lowestMargin = Infinity
      const bad: string[] = []
      // Every step for the first 60 s, when the margin is tightest, then every 0.1 s.
      run(
        engine,
        60,
        inputs,
        (s) => {
          bad.push(...nonFinite(s))
          lowestMargin = Math.min(lowestMargin, read(s, 'boilingMargin'))
        },
        FIXED_STEP_S,
      )
      const s60 = engine.snapshot()
      run(
        engine,
        540,
        inputs,
        (s) => {
          bad.push(...nonFinite(s))
          lowestMargin = Math.min(lowestMargin, read(s, 'boilingMargin'))
        },
        0.1,
      )
      expect(bad).toEqual([])
      expect(s60.scram).not.toBeNull()
      expect(s60.scram?.cause).not.toBe('manual')
      expect(s60.scram?.cause).toBe(flowLimit?.id)
      expect((s60.scram?.atTimeS ?? Infinity) - t0).toBeLessThanOrEqual(3)
      expect(lowestMargin).toBeGreaterThan(0)
    },
  )
})

describe('2.1 criterion 7: the neutron source has a PWR value, and a restart works with PWR data', () => {
  test.skipIf(!(dataDone && SOURCE_FIELD.published))(
    'the PWR data sets a positive source (waits for 2.1 and the field)',
    () => {
      const s = sourceOf(pwr)
      expect(s).toBeDefined()
      expect(Number.isFinite(s ?? NaN)).toBe(true)
      expect(s ?? 0).toBeGreaterThan(0)
    },
  )

  // Criterion 2 of 2.0 (the floor after an hour) already runs on the PWR data in neutronSource.test.ts,
  // so it covers the 2.1 data once that lands. The restart runs here with the real rods.
  restartTests(pwr, controls, dataDone && STEPS.engineHasSource, ' (waits for 2.0 and 2.1)')
})
