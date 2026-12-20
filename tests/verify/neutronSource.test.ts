/**
 * Independent tests for step 2.0, the neutron source in the shared engine. Written from the 2.0
 * criteria in ROADMAP.md, docs/SPEC.md section 7, the types in src/data/types.ts and the public engine
 * exports, before any source term was read.
 *
 * WHERE THE SOURCE FIELD IS: the field name, its place in the data and its unit are set in one place,
 * `tests/verify/neutronSourceField.ts`, which this file and `pwr.test.ts` both read. Tests that need the
 * field are skipped until `SOURCE_FIELD.published` is true there. Tests that need the engine feature
 * but not the field name are skipped until `STEPS.engineHasSource` is true.
 *
 * Expected values, from point kinetics with a source (working in `theory.ts`):
 *
 * 1. Below critical the steady level is n = -S Lambda / rho. With the stub PWR generation time
 *    Lambda = 2e-5 s:
 *      S = 1e-3 per s:  rho = -500 pcm gives 1e-3 x 2e-5 / 0.005 = 4.0e-6
 *                       rho = -6000 pcm gives 1e-3 x 2e-5 / 0.06 = 3.33e-7
 *      S = 1e-5 per s:  4.0e-8 and 3.33e-9
 *    With a fast reactor generation time of 4e-7 s and S = 1e-3, rho = -2000 pcm gives 2.0e-8.
 *    The tests work the value out from the data at run time, so they still hold when 2.1 changes
 *    Lambda. The slowest mode below critical fades with a time constant of about 81 to 85 s, so 30
 *    minutes leave only the source-driven level (start state x exp(-1800 / 85) = 6e-10 of it).
 *
 * 2. The window after one hour at the deepest shutdown, 1e-10 to 1e-6, follows from the same law: with
 *    |rho| about 0.04 to 0.1 for a PWR, it needs S between about 2e-7 and 2e-3 per s. This is the
 *    builder's choice, so the test checks the window and not a value.
 *
 * 3. Restart at +300 pcm: the inhour equation gives a stable period of 7.08 s with the stub PWR groups.
 *    From 1e-10 to 1e-2 is ln(1e8) = 18.4 e-foldings, so about 130 s once the rods are there, well
 *    inside 10 minutes. A SCRAM keeps every rod in until a reset, so the restart starts from the
 *    deepest shutdown the sliders allow without one, and boron goes back to its default before the
 *    rods move (criterion changed at cf1a816). The test compares the measured period with the
 *    inhour period for the mean reactivity it actually held, within 10%.
 *
 * 4. At full power the source adds S to dn/dt where the fission terms are of size beta / Lambda = 325
 *    per s, so S = 1e-3 per s shifts power by about 3e-6, far under 0.01%.
 */
import { describe, expect, test } from 'vitest'
import { createSimulationLoop } from '../../src/app/simulationLoop'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import type { EngineSnapshot, ReactorPhysics } from '../../src/data/types'
import { createEngine, FIXED_STEP_S } from '../../src/physics/engine'
import { createSimulationStore, SPEEDS } from '../../src/store/simulation'
import { SOURCE_FIELD, STEPS } from './neutronSourceField'
import { restartTests } from './restartSuite'
import {
  deepestSliderInputs,
  defaultsOf,
  nonFinite,
  read,
  run,
  sourceDrivenLevel,
  stablePeriodS,
  withSource,
} from './theory'

const pwr = pwrData.physics
const controls = pwrData.controls

/** Tests that set the source need the field in the types and the term in the engine. */
const fieldReady = SOURCE_FIELD.published && STEPS.engineHasSource
const engineReady = STEPS.engineHasSource

const referenceBoron = (): number => {
  const boron = pwr.referenceInputs.boronPpm
  if (boron === undefined) throw new Error('the PWR has no boron input')
  return boron
}

/**
 * The PWR kinetics with no feedback, no trips and boron worth -1 pcm per ppm with no mixing delay, so
 * extra boron sets the reactivity exactly. The tests still read the reactivity from the snapshot.
 */
function lawPhysics(
  sourcePerS: number | undefined,
  promptGenerationTimeS?: number,
): ReactorPhysics {
  const base: ReactorPhysics = {
    ...pwr,
    kinetics: {
      ...pwr.kinetics,
      promptGenerationTimeS: promptGenerationTimeS ?? pwr.kinetics.promptGenerationTimeS,
    },
    feedback: { fuelPcmPerK: 0, coolantPcmPerK: 0, linearPcm: { boronPpm: -1 } },
    limits: [],
    inputRatesPerS: {},
  }
  return withSource(base, sourcePerS)
}

/**
 * Hold a reactivity below critical for 30 minutes and return the level at the end and 5 minutes
 * before. Just after the step, the longest-lived precursor group carries about beta_1 / (beta - rho)
 * of the power: 0.000215 / 0.0115 = 1.9% at -500 pcm. Its mode shrinks by exp(-1800 / 85) = 6.5e-10
 * (see `theory.ts`), leaving 1.2e-11 against a level of 4e-8 for the smaller source: 0.03%.
 */
function holdBelowCritical(physics: ReactorPhysics, rhoPcm: number) {
  const engine = createEngine(physics)
  const inputs = { ...physics.referenceInputs, boronPpm: referenceBoron() - rhoPcm }
  const before = run(engine, 1500, inputs)
  const end = run(engine, 300, inputs)
  return { before, end }
}

const HOUR = 3600
const RHOS = [-500, -1000, -2000, -4000, -6000]

describe('2.0 criterion 1: below critical, power follows P = -S x Lambda / rho within 5%', () => {
  const cases = [1e-5, 1e-3].flatMap((s) => RHOS.map((rho) => [s, rho] as const))

  test.skipIf(!fieldReady).each(cases)(
    'S = %d per s at %d pcm (waits for the source field and the 2.0 engine)',
    (sourcePerS, rhoPcm) => {
      const physics = lawPhysics(sourcePerS)
      const { before, end } = holdBelowCritical(physics, rhoPcm)
      expect(nonFinite(end)).toEqual([])
      // No feedback, so the reactivity is what the boron set.
      expect(Math.abs(end.reactivityPcm.total - rhoPcm)).toBeLessThan(0.5)
      const expected = sourceDrivenLevel(physics.kinetics, sourcePerS, end.reactivityPcm.total)
      expect(
        Math.abs(end.fissionFraction / expected - 1),
        `got ${end.fissionFraction}, theory ${expected}`,
      ).toBeLessThan(0.05)
      // Settled: under 1% change in the last 5 minutes.
      expect(Math.abs(end.fissionFraction / before.fissionFraction - 1)).toBeLessThan(0.01)
    },
  )

  test.skipIf(!fieldReady)(
    'the level scales with the generation time: a fast reactor value of 4e-7 s at -2000 pcm',
    () => {
      const physics = lawPhysics(1e-3, 4e-7)
      const { end } = holdBelowCritical(physics, -2000)
      // 1e-3 x 4e-7 / 0.02 = 2.0e-8
      const expected = sourceDrivenLevel(physics.kinetics, 1e-3, end.reactivityPcm.total)
      expect(expected).toBeCloseTo(2e-8, 12)
      expect(Math.abs(end.fissionFraction / expected - 1)).toBeLessThan(0.05)
    },
  )

  /** S = -P rho / Lambda, from a run with the field left out, so the shared default applies. */
  const impliedDefault = (lambda: number): number => {
    const { end } = holdBelowCritical(lawPhysics(undefined, lambda), -2000)
    return (-end.fissionFraction * end.reactivityPcm.total * 1e-5) / lambda
  }
  // The three tests below run in order and share the default found by the first.
  const shared = { slow: NaN }

  test.skipIf(!fieldReady)(
    'the field is optional: with it left out, a positive default applies',
    () => {
      shared.slow = impliedDefault(2e-5)
      expect(Number.isFinite(shared.slow)).toBe(true)
      expect(shared.slow).toBeGreaterThan(0)
    },
  )

  test.skipIf(!fieldReady)(
    'the default is shared: a reactor with a 50 times shorter Lambda implies the same S',
    () => {
      expect(Number.isFinite(shared.slow), 'the test before must run first').toBe(true)
      expect(Math.abs(impliedDefault(4e-7) / shared.slow - 1)).toBeLessThan(0.05)
    },
  )

  test.skipIf(!fieldReady)(
    'the default is in the same unit as the field: setting the field to it gives the same level',
    () => {
      expect(Number.isFinite(shared.slow), 'the first test must run first').toBe(true)
      const { end } = holdBelowCritical(lawPhysics(shared.slow), -2000)
      const expected = sourceDrivenLevel(pwr.kinetics, shared.slow, end.reactivityPcm.total)
      expect(Math.abs(end.fissionFraction / expected - 1)).toBeLessThan(0.05)
    },
  )
})

describe('2.0 criterion 2: after one hour at the deepest shutdown, power settles at a floor', () => {
  // SCRAM plus every slider at its deepest end. The two tests share one engine and run in order, so
  // that each stays short: 30 minutes, then the next 30.
  const floor = {
    engine: createEngine(pwr),
    inputs: deepestSliderInputs(pwr, controls),
    lowest: Infinity,
    bad: [] as string[],
    halfHour: null as EngineSnapshot | null,
  }
  const watch = (s: EngineSnapshot) => {
    floor.lowest = Math.min(floor.lowest, s.fissionFraction)
    floor.bad.push(...nonFinite(s))
  }

  test.skipIf(!engineReady)('first 30 minutes after the SCRAM: every value finite', () => {
    floor.engine.scram('manual')
    floor.halfHour = run(floor.engine, HOUR / 2, floor.inputs, watch, 0.1)
    expect(floor.bad.slice(0, 5)).toEqual([])
    expect(floor.halfHour.reactivityPcm.total).toBeLessThan(0)
  })

  test.skipIf(!engineReady)(
    'after one hour: between 1e-10 and 1e-6 of full power, settled, and never at the solver limit',
    () => {
      expect(floor.halfHour, 'the first half must run first').not.toBeNull()
      const at50min = run(floor.engine, HOUR / 2 - 600, floor.inputs, watch, 0.1)
      const atHour = run(floor.engine, 600, floor.inputs, watch, 0.1)
      expect(atHour.timeS).toBeCloseTo(HOUR, 3)
      expect(floor.bad.slice(0, 5)).toEqual([])
      expect(atHour.reactivityPcm.total).toBeLessThan(0)
      expect(atHour.fissionFraction).toBeGreaterThanOrEqual(1e-10)
      expect(atHour.fissionFraction).toBeLessThanOrEqual(1e-6)
      // Never fell to the solver's lower limit on the way: the lowest value seen, every 0.1 s over the
      // whole hour, is still inside the window.
      expect(floor.lowest).toBeGreaterThanOrEqual(1e-10)
      // Settled: under 2% change in the last 10 minutes.
      expect(Math.abs(atHour.fissionFraction / at50min.fissionFraction - 1)).toBeLessThan(0.02)
    },
  )
})

describe('2.0 criterion 3: after that hour, boron back and rods to +300 pcm reach 1% in 10 minutes', () => {
  /**
   * A SCRAM keeps every rod in until a reset, so the restart starts from the deepest shutdown the
   * sliders allow without a SCRAM. Boron then goes back to its default, then the rods come out.
   *
   * Why the rods here have at least 6000 pcm. With boron back at its default, the stub's own 1500 pcm
   * can reach +300 pcm. But with the rods in, the stub is then only 74 pcm below critical (measured on
   * main at cf1a816: rods -1277, fuel +819, coolant +384 pcm after an hour shut down). At -74 pcm the
   * source-driven level is S x 2e-5 / 0.00074, which is 5e-5 for S = 2e-3, still inside the range the
   * 2.0 floor allows. From there, power would grow past 3% within the 40 s that the period measurement
   * waits for the other modes to fade, so the test could fail for a reason that has nothing to do with
   * the engine. With 6000 pcm the rods-in state is about 3900 pcm below critical, and the level stays
   * near 1e-6 or less for any S the floor allows. This checks the engine. `pwr.test.ts` repeats the
   * restart with the real PWR rods after 2.1, with no change to them.
   */
  const physics: ReactorPhysics = {
    ...pwr,
    rods: { ...pwr.rods, worthPcm: Math.max(pwr.rods.worthPcm, 6000) },
  }

  restartTests(physics, controls, engineReady, ' (waits for the 2.0 engine)')

  test('the inhour solver used here gives the hand-checked value for the Keepin groups', () => {
    const keepin = {
      beta: [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
      lambdaPerS: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01],
      promptGenerationTimeS: 2e-5,
    } as const
    expect(stablePeriodS(keepin, 300)).toBeCloseTo(7.079, 2)
    // Small reactivity: period about (sum of beta_i / lambda_i) / rho = 0.08469 / 1e-5 = 8469 s.
    expect(stablePeriodS(keepin, 1) / 8469).toBeCloseTo(1, 2)
  })
})

describe('2.0 criterion 4: at steady full power the source changes power by under 0.01%', () => {
  test('fission power stays within 0.01% of full for 10 minutes at the slider defaults', () => {
    const engine = createEngine(pwr)
    let worst = 0
    run(engine, 600, defaultsOf(controls), (s) => {
      worst = Math.max(worst, Math.abs(s.fissionFraction - 1))
    })
    expect(worst).toBeLessThan(1e-4)
  })

  test.skipIf(!fieldReady)('with the source, compared with no source, for 10 minutes', () => {
    const withIt = createEngine(pwr)
    const without = createEngine(withSource(pwr, 0))
    const inputs = defaultsOf(controls)
    let worst = 0
    for (let i = 0; i < 600; i++) {
      const a = run(withIt, 1, inputs)
      const b = run(without, 1, inputs)
      worst = Math.max(worst, Math.abs(a.fissionFraction / b.fissionFraction - 1))
    }
    expect(worst).toBeLessThan(1e-4)
  })
})

describe('2.0 criterion 5: no NaN or infinite values, and energy balance still holds', () => {
  /** Engine units: mass flow at rated = rated power / (cp x rated rise). PWR, single phase. */
  function energyBalance(s: EngineSnapshot, physics: ReactorPhysics) {
    const { cooling } = physics.thermal
    if (cooling.kind !== 'loop') throw new Error('needs a coolant loop')
    const made = read(s, 'thermalPowerFraction')
    const removed = s.turbineFlowFraction
    const riseK = cooling.outletTemperatureK - cooling.inletTemperatureK
    const carried =
      (read(s, 'coolantFlow') *
        (read(s, 'coolantOutletTemperature') - read(s, 'coolantInletTemperature'))) /
      riseK
    return { heldVsRemoved: removed / made - 1, heldVsCarried: carried / made - 1 }
  }

  // The tests below share one engine and run in order, to keep each one short.
  const life = { engine: createEngine(pwr), inputs: defaultsOf(controls) }

  test('first, 10 minutes at full power: heat made equals heat removed within 0.1% (the 1.6 limit)', () => {
    const steady = run(life.engine, 600, life.inputs)
    expect(nonFinite(steady)).toEqual([])
    const balance = energyBalance(steady, pwr)
    expect(Math.abs(balance.heldVsRemoved)).toBeLessThan(0.001)
    expect(Math.abs(balance.heldVsCarried)).toBeLessThan(0.001)
  })

  test.each([1, 2])(
    'then a SCRAM and an hour shut down, half %d of 2: every value finite',
    (half) => {
      if (half === 1) life.engine.scram('manual')
      const bad: string[] = []
      const end = run(life.engine, HOUR / 2, life.inputs, (s) => bad.push(...nonFinite(s)), 0.5)
      expect(bad.slice(0, 5)).toEqual([])
      expect(end.scram).not.toBeNull()
      expect(end.fissionFraction).toBeGreaterThan(0)
      expect(end.timeS).toBeCloseTo(600 + (half * HOUR) / 2, 3)
    },
  )

  test('then a reset: back to the start, and balanced again after 10 minutes', () => {
    life.engine.reset()
    expect(life.engine.snapshot()).toEqual(createEngine(pwr).snapshot())
    const again = run(life.engine, 600, life.inputs)
    expect(nonFinite(again)).toEqual([])
    const balance = energyBalance(again, pwr)
    expect(Math.abs(balance.heldVsRemoved)).toBeLessThan(0.001)
    expect(Math.abs(balance.heldVsCarried)).toBeLessThan(0.001)
    expect(Math.abs(again.fissionFraction - 1)).toBeLessThan(1e-4)
  })

  /**
   * The loop always moves the engine in whole fixed steps, so the speed only changes how many steps
   * run in each frame. The hour-long shutdown is tested on the engine above. Here each speed runs 10
   * minutes of shutdown (2 minutes at 1x), enough to cross the SCRAM and the fast fall, with every
   * frame checked.
   */
  test.each(SPEEDS.map((speed) => [speed]))(
    'through the store loop at speed %d: SCRAM, shutdown, reset',
    (speed) => {
      const store = createSimulationStore()
      store.getState().load('pwr', defaultsOf(controls))
      store.getState().setSpeed(speed)
      const loop = createSimulationLoop(store, pwr)
      const bad: string[] = []
      const frame = () => {
        loop.frame(100)
        const s = store.getState().snapshot
        if (s === null) bad.push('no snapshot')
        else bad.push(...nonFinite(s))
      }
      for (let i = 0; i < 20; i++) frame()
      store.getState().scram()
      const shutdownS = speed === 1 ? 120 : 600
      const frames = speed === 0 ? 100 : Math.round(shutdownS / (0.1 * speed))
      for (let i = 0; i < frames; i++) frame()
      const shut = store.getState().snapshot
      if (speed > 0) {
        expect(shut?.scram).not.toBeNull()
        expect(shut?.timeS ?? 0).toBeGreaterThanOrEqual(shutdownS)
      }
      store.getState().reset()
      for (let i = 0; i < 20; i++) frame()
      loop.dispose()
      expect(bad.slice(0, 5)).toEqual([])
      const after = store.getState().snapshot
      expect(after?.scram ?? null).toBeNull()
      expect(Math.abs((after?.fissionFraction ?? 0) - 1)).toBeLessThan(0.01)
    },
  )

  test('the fixed step is the one the loop uses at every speed', () => {
    expect(FIXED_STEP_S).toBeGreaterThan(0)
    expect(FIXED_STEP_S).toBeLessThanOrEqual(1 / 60)
  })
})
