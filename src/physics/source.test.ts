/**
 * Step 2.0: a constant neutron source in point kinetics, so that a restart after a long shutdown is
 * realistic. Each `describe` block below is one acceptance criterion from ROADMAP.md.
 */
import { describe, expect, test } from 'vitest'
import { physics as pwr } from '../data/reactors/pwr/physics'
import type {
  EngineInputs,
  EngineSnapshot,
  KineticsParams,
  ReactorEngine,
  ReactorPhysics,
} from '../data/types'
import { createEngine, FIXED_STEP_S } from './engine'
import {
  createKinetics,
  DEFAULT_SOURCE_SHARE,
  type KineticsState,
  neutronSourcePerS,
  stepKinetics,
} from './kinetics'
import { rodWorthPcm } from './reactivity'

const PCM = 1e-5
const LONG = 60_000

/**
 * The stub PWR kinetics with a source given as the share f (no unit), so that cases with different
 * generation times shut down to the same level. The data field is the source in 1/s: f / generation time.
 */
function withSource(share: number, promptGenerationTimeS = 2e-5): KineticsParams {
  return {
    ...pwr.kinetics,
    promptGenerationTimeS,
    neutronSourcePerS: share / promptGenerationTimeS,
  }
}

/** The stub PWR with its kinetics given a source. */
function pwrWithSource(share: number): ReactorPhysics {
  return { ...pwr, kinetics: withSource(share) }
}

/** Runs the kinetics for `durationS` at `reactivityPcm(t)`, and returns the lowest power on the way. */
function run(
  state: KineticsState,
  params: KineticsParams,
  reactivityPcm: (timeS: number) => number,
  durationS: number,
  stepS = FIXED_STEP_S,
): number {
  let lowest = state.power
  const steps = Math.round(durationS / stepS)
  for (let i = 0; i < steps; i++) {
    stepKinetics(state, params, reactivityPcm(i * stepS), stepS)
    lowest = Math.min(lowest, state.power)
  }
  return lowest
}

/**
 * The stable period from the inhour equation, s, for reactivity above zero:
 * reactivity = generation time x w + sum(beta_i w / (w + lambda_i)), and the period is 1 / w.
 */
function stablePeriodS(params: KineticsParams, reactivityPcm: number): number {
  const rho = reactivityPcm * PCM
  const inhour = (w: number) =>
    params.beta.reduce(
      (sum, beta, i) => sum + (beta * w) / (w + params.lambdaPerS[i]!),
      params.promptGenerationTimeS * w,
    )
  let low = 0
  let high = rho / params.promptGenerationTimeS
  for (let n = 0; n < 200; n++) {
    const middle = (low + high) / 2
    if (inhour(middle) < rho) low = middle
    else high = middle
  }
  return 2 / (low + high)
}

function expectHealthy(state: KineticsState) {
  for (const value of [state.power, ...state.precursors]) {
    expect(Number.isFinite(value)).toBe(true)
    expect(value).toBeGreaterThan(0)
  }
}

describe('criterion 1: below critical, power follows P = -S x generation time / reactivity', () => {
  const cases = [DEFAULT_SOURCE_SHARE, 1e-8].flatMap((fraction) =>
    [2e-5, 1e-3].flatMap((generationTimeS) =>
      [-500, -1000, -2000, -4000, -6000].map(
        (reactivityPcm) => [fraction, generationTimeS, reactivityPcm] as const,
      ),
    ),
  )

  test.each(cases)(
    'source %d, generation time %d s, %d pcm',
    (fraction, generationTimeS, reactivityPcm) => {
      const params = withSource(fraction, generationTimeS)
      // S in the formula is the data field, in 1/s.
      const sourcePerS = params.neutronSourcePerS!
      const expected = (-sourcePerS * generationTimeS) / (reactivityPcm * PCM)
      const state = createKinetics(params)
      // Four hours settles every group: the slowest precursors live 80 s.
      run(state, params, () => reactivityPcm, 4 * 3600, 1)
      // The criterion allows 5%. The only difference is f in the denominator, 2e-6 at most here.
      expect(Math.abs(state.power / expected - 1)).toBeLessThan(0.05)
      expect(Math.abs(state.power / expected - 1)).toBeLessThan(1e-5)

      // Once there, the fixed step holds that level exactly.
      const settled = state.power
      run(state, params, () => reactivityPcm, 10)
      expect(Math.abs(state.power / settled - 1)).toBeLessThan(1e-9)
    },
  )
})

describe('criterion 2: one hour shut down settles between 1e-10 and 1e-6 of full power', () => {
  // -7877 pcm is the deepest the stub PWR allows when hot: a SCRAM (-5000), every control rod in
  // (-1277) and the most boron (-1600). -20000 pcm is deeper than any design here.
  test.each([-1300, -7877, -20000])(
    '%d pcm, from full power, at the fixed step',
    (reactivityPcm) => {
      const state = createKinetics(pwr.kinetics)
      const lowest = run(state, pwr.kinetics, () => reactivityPcm, 3600)
      expectHealthy(state)
      expect(state.power).toBeGreaterThan(1e-10)
      expect(state.power).toBeLessThan(1e-6)
      // Settled at the source level, and never near the solver's lower limit of 1e-200.
      const level = DEFAULT_SOURCE_SHARE / (DEFAULT_SOURCE_SHARE - reactivityPcm * PCM)
      expect(Math.abs(state.power / level - 1)).toBeLessThan(0.01)
      expect(lowest).toBeGreaterThan(0.99 * level)
    },
    LONG,
  )

  test('with no source, the same hour ends far lower: this is what the source fixes', () => {
    const params = withSource(0)
    const state = createKinetics(params)
    run(state, params, () => -7877, 3600, 1)
    expect(state.power).toBeLessThan(1e-20)
  })
})

describe('criterion 3: after that hour, +300 pcm reaches 1% within 10 minutes', () => {
  /** Shuts down for an hour, then follows `restartPcm` until power reaches 1%. */
  function restart(restartPcm: (timeS: number) => number) {
    const params = pwr.kinetics
    const state = createKinetics(params)
    run(state, params, () => -7877, 3600)
    const startPower = state.power
    let timeS = 0
    /** When power first passed each level, s after the restart began. */
    const passed = new Map<number, number>()
    const levels = [1e-6, 1e-3, 1e-2]
    while (state.power < 1e-2 && timeS < 1200) {
      stepKinetics(state, params, restartPcm(timeS), FIXED_STEP_S)
      timeS += FIXED_STEP_S
      expectHealthy(state)
      for (const level of levels) {
        if (state.power >= level && !passed.has(level)) passed.set(level, timeS)
      }
    }
    const measuredPeriodS = (passed.get(1e-3)! - passed.get(1e-6)!) / Math.log(1e3)
    return { startPower, toOnePercentS: passed.get(1e-2)!, measuredPeriodS }
  }

  const expectedPeriodS = stablePeriodS(pwr.kinetics, 300)

  test('the expected stable period is about 7 s', () => {
    expect(expectedPeriodS).toBeGreaterThan(5)
    expect(expectedPeriodS).toBeLessThan(10)
  })

  test(
    'a step to +300 pcm',
    () => {
      const result = restart(() => 300)
      expect(result.toOnePercentS).toBeLessThan(600)
      expect(Math.abs(result.measuredPeriodS / expectedPeriodS - 1)).toBeLessThan(0.1)
    },
    LONG,
  )

  test(
    'rods withdrawn steadily over 60 s to +300 pcm',
    () => {
      const result = restart((timeS) => -7877 + (300 + 7877) * Math.min(1, timeS / 60))
      expect(result.toOnePercentS).toBeLessThan(600)
      expect(Math.abs(result.measuredPeriodS / expectedPeriodS - 1)).toBeLessThan(0.1)
    },
    LONG,
  )
})

describe('criterion 4: at full power the source changes fission power by less than 0.01%', () => {
  test('zero reactivity holds power 1 exactly for 10 minutes, at any source strength', () => {
    for (const fraction of [DEFAULT_SOURCE_SHARE, 1e-8, 1e-6]) {
      const params = withSource(fraction)
      const state = createKinetics(params)
      run(state, params, () => 0, 600)
      expect(Math.abs(state.power - 1)).toBeLessThan(1e-12)
    }
  })

  test('transients at power match the same core with no source', () => {
    const ride = (timeS: number) => (timeS < 30 ? 100 : timeS < 60 ? -100 : 500 * Math.sin(timeS))
    const withDefault = createKinetics(pwr.kinetics)
    const without = createKinetics(withSource(0))
    let worst = 0
    for (let i = 0; i < Math.round(120 / FIXED_STEP_S); i++) {
      stepKinetics(withDefault, pwr.kinetics, ride(i * FIXED_STEP_S), FIXED_STEP_S)
      stepKinetics(without, withSource(0), ride(i * FIXED_STEP_S), FIXED_STEP_S)
      worst = Math.max(worst, Math.abs(withDefault.power / without.power - 1))
    }
    expect(worst).toBeLessThan(1e-4)
    // Measured: 8e-7. The source matters most where power dips lowest in the ride.
    expect(worst).toBeLessThan(1e-5)
  })

  test(
    'the engine holds full power exactly, and a ride at power matches an engine with no source',
    () => {
      const plain = createEngine(pwr)
      const without = createEngine(pwrWithSource(0))
      expect(runEngine(plain, 600).fissionFraction).toBeCloseTo(1, 12)
      let worst = 0
      const ride: EngineInputs[] = [{ load: 0.6 }, { rodWithdrawal: 0.8 }, { boronPpm: 700 }, {}]
      for (const change of ride) {
        const inputs = { ...pwr.referenceInputs, ...change }
        for (let i = 0; i < Math.round(60 / FIXED_STEP_S); i++) {
          plain.step(FIXED_STEP_S, inputs)
          without.step(FIXED_STEP_S, inputs)
          const a = plain.snapshot().fissionFraction
          const b = without.snapshot().fissionFraction
          worst = Math.max(worst, Math.abs(a / b - 1))
        }
      }
      expect(worst).toBeLessThan(1e-4)
    },
    LONG,
  )
})

describe('criterion 5: no NaN or infinite values, and the energy balance holds', () => {
  test.each([FIXED_STEP_S, 0.05, 1, 10])(
    'steps of %d s through a SCRAM, a long shutdown, a reset and a restart',
    (stepS) => {
      const engine = createEngine(pwr)
      const check = (s: EngineSnapshot) => {
        for (const [id, value] of Object.entries(s.readouts)) {
          if (id === 'period') expect(value).not.toBeNaN()
          else expect(Number.isFinite(value), id).toBe(true)
        }
        expect(Number.isFinite(s.reactivityPcm.total)).toBe(true)
        expect(Number.isFinite(s.fissionFraction)).toBe(true)
        expect(s.fissionFraction).toBeGreaterThan(1e-12)
      }
      // A snapshot makes new objects, so at short steps look once in each simulated second.
      const every = Math.max(1, Math.round(1 / stepS))
      const phase = (durationS: number, inputs: EngineInputs) => {
        for (let i = 1; i <= Math.round(durationS / stepS); i++) {
          engine.step(stepS, inputs)
          if (i % every === 0) check(engine.snapshot())
        }
      }
      engine.scram('manual')
      phase(3600, { rodWithdrawal: 0, boronPpm: 1000 })
      expect(engine.snapshot().fissionFraction).toBeLessThan(1e-6)
      engine.reset()
      check(engine.snapshot())
      phase(600, { rodWithdrawal: 0, boronPpm: 1000 })
      phase(600, { rodWithdrawal: 1, boronPpm: 600 })
    },
    LONG,
  )

  test(
    'energy balance through a slow shutdown and a restart, as in step 1.6',
    () => {
      // Stored heat: fuel, core water, and the loop at the inlet temperature. As in step 1.6, the loop
      // holds rated mass flow x specific heat x loop time = rated power x loop time / rise, J/K.
      const { thermal } = pwr
      const loop = thermal.cooling
      if (loop.kind !== 'loop' || thermal.fuel.kind !== 'solid') throw new Error('not a loop')
      const ratedW = thermal.ratedPowerW
      const loopJPerK =
        (ratedW * loop.loopTimeS) / (loop.outletTemperatureK - loop.inletTemperatureK)
      const fuelJPerK = thermal.fuel.heatCapacityJPerK
      const inletOf = (s: EngineSnapshot) => s.readouts.coolantInletTemperature!
      const averageOf = (s: EngineSnapshot) =>
        (inletOf(s) + s.readouts.coolantOutletTemperature!) / 2
      const stored = (s: EngineSnapshot) =>
        fuelJPerK * s.readouts.fuelTemperature! +
        loop.coreHeatCapacityJPerK * averageOf(s) +
        loopJPerK * inletOf(s)
      // With no SCRAM, all heat removed goes to the turbine.
      const net = (s: EngineSnapshot) =>
        (s.readouts.thermalPowerFraction! - s.turbineFlowFraction) * ratedW

      const engine = createEngine({ ...pwr, limits: [] })
      let last = engine.snapshot()
      const startJ = stored(last)
      let netJ = 0
      let timeS = 0
      const phase = (durationS: number, inputs: EngineInputs) => {
        for (let i = 0; i < Math.round(durationS / FIXED_STEP_S); i++) {
          engine.step(FIXED_STEP_S, inputs)
          const now = engine.snapshot()
          netJ += ((net(last) + net(now)) / 2) * FIXED_STEP_S
          last = now
        }
        timeS += durationS
        // The 1.6 limit: 0.1% of the heat made at rated power, or 0.1 s of it if that is more.
        const marginJ = ratedW * Math.max(0.1, 0.001 * timeS)
        expect(Math.abs(stored(last) - startJ - netJ)).toBeLessThan(marginJ)
      }
      phase(300, { ...pwr.referenceInputs, rodWithdrawal: 0, boronPpm: 1000 })
      phase(300, { ...pwr.referenceInputs, rodWithdrawal: 1 })
    },
    LONG,
  )
})

describe('a restart in the engine with the stub PWR', () => {
  test(
    'an hour shut down with rods and boron, then rods out to +300 pcm',
    () => {
      const engine = createEngine(pwr)
      // The deepest shutdown the controls allow without a SCRAM, which a restart cannot undo.
      const shutdown = { ...pwr.referenceInputs, rodWithdrawal: 0, boronPpm: 1000 }
      // Rods and boron reach their targets in 100 s. After 10 minutes nothing changes fast, so 1 s
      // steps keep the test quick, as in the engine's own decay heat tests.
      let lowest = 1
      for (let i = 1; i <= Math.round(600 / FIXED_STEP_S); i++) {
        engine.step(FIXED_STEP_S, shutdown)
        if (i % 20 === 0) lowest = Math.min(lowest, engine.snapshot().fissionFraction)
      }
      for (let i = 0; i < 3000; i++) {
        engine.step(1, shutdown)
        lowest = Math.min(lowest, engine.snapshot().fissionFraction)
      }
      const shut = engine.snapshot()
      expect(shut.scram).toBeNull()
      expect(shut.fissionFraction).toBeGreaterThan(1e-10)
      expect(shut.fissionFraction).toBeLessThan(1e-6)
      expect(lowest).toBeGreaterThan(1e-10)

      // Boron back to its reference, and rods out to the place that gives +300 pcm with the
      // temperatures of the cold, shut down core.
      const { fuel, coolant } = shut.reactivityPcm
      const rodsPcm = 300 - fuel - coolant
      const { worthPcm } = pwr.rods
      const reference = rodWorthPcm(pwr.referenceInputs.rodWithdrawal!, worthPcm)
      let low = 0
      let high = 1
      for (let n = 0; n < 60; n++) {
        const middle = (low + high) / 2
        if (rodWorthPcm(middle, worthPcm) - reference < rodsPcm) low = middle
        else high = middle
      }
      const restart = { ...pwr.referenceInputs, rodWithdrawal: low }

      let timeS = 0
      const times = new Map<number, number>()
      const reactivity: number[] = []
      while (engine.snapshot().fissionFraction < 1e-2 && timeS < 1200) {
        engine.step(FIXED_STEP_S, restart)
        timeS += FIXED_STEP_S
        const s = engine.snapshot()
        for (const level of [1e-6, 1e-3, 1e-2]) {
          if (s.fissionFraction >= level && !times.has(level)) times.set(level, timeS)
        }
        if (times.has(1e-6) && !times.has(1e-3)) reactivity.push(s.reactivityPcm.total)
      }
      expect(engine.snapshot().scram).toBeNull()
      expect(times.get(1e-2)!).toBeLessThan(600)
      // Compare with the stable period at the reactivity there really was, which feedback moves a little.
      const meanPcm = reactivity.reduce((sum, value) => sum + value, 0) / reactivity.length
      expect(Math.abs(meanPcm - 300)).toBeLessThan(10)
      const measuredPeriodS = (times.get(1e-3)! - times.get(1e-6)!) / Math.log(1e3)
      expect(Math.abs(measuredPeriodS / stablePeriodS(pwr.kinetics, meanPcm) - 1)).toBeLessThan(0.1)
    },
    LONG,
  )
})

describe('the data field and its default', () => {
  test('a reactor that leaves the field out gets the shared default, f / generation time', () => {
    expect(pwr.kinetics.neutronSourcePerS).toBeUndefined()
    for (const promptGenerationTimeS of [4e-7, 2e-5, 1e-3]) {
      const params = { ...pwr.kinetics, promptGenerationTimeS }
      expect(neutronSourcePerS(params)).toBeCloseTo(
        DEFAULT_SOURCE_SHARE / promptGenerationTimeS,
        12,
      )
    }
  })

  test('a value in the data is used as it is, and zero turns the source off', () => {
    expect(neutronSourcePerS({ ...pwr.kinetics, neutronSourcePerS: 3e-4 })).toBe(3e-4)
    expect(neutronSourcePerS({ ...pwr.kinetics, neutronSourcePerS: 0 })).toBe(0)
  })
})

describe('bad source values', () => {
  test.each([-1e-10, NaN, Infinity])('a source share of %d is refused', (fraction) => {
    const params = withSource(fraction)
    const state = createKinetics(params)
    const before = structuredClone(state)
    expect(() => stepKinetics(state, params, 0, FIXED_STEP_S)).toThrow(RangeError)
    expect(state).toEqual(before)
    expect(() => createEngine(pwrWithSource(fraction))).toThrow(RangeError)
  })

  test('a strong source stays finite and positive above prompt critical, at any step', () => {
    for (const stepS of [FIXED_STEP_S, 1, 60]) {
      const params = withSource(1e-4, 1e-6)
      const state = createKinetics(params)
      run(state, params, () => -20000, 600, stepS)
      expectHealthy(state)
      run(state, params, () => 1000, stepS)
      expectHealthy(state)
    }
  })
})

function runEngine(engine: ReactorEngine, durationS: number): EngineSnapshot {
  for (let i = 0; i < Math.round(durationS / FIXED_STEP_S); i++) {
    engine.step(FIXED_STEP_S, pwr.referenceInputs)
  }
  return engine.snapshot()
}
