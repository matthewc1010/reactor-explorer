/**
 * Independent tests for step 1.6, written from docs/SPEC.md section 7, the criteria in ROADMAP.md and
 * the rules in src/data/types.ts before the engine was read.
 *
 * Steady state, worked out from the heat path rules. With P the heat made and w the flow, both as
 * fractions of rated, L the load and S the sink (which the inlet slider shifts):
 *   average coolant  Ta = S + P max((Ta0 - S0) / L, (outlet0 - inlet0) / 2 / w)
 *   average fuel     Tf = Ta + (Tf0 - Ta0) P / w^0.8
 *   inlet and outlet Ta -/+ (outlet0 - inlet0) P / w / 2
 *   reactivity       rods and boron + fuelPcm (Tf - Tf0) + coolantPcm (Ta - Ta0) = 0
 * For the stub PWR, Ta0 = 582.15, Ta0 - S0 = 24, Tf0 - Ta0 = 317.85 and the rise is 34 K.
 *
 * Changed in step 1.7, because the heat path rules in src/data/types.ts changed (commit f928cd4): heat
 * removed is now also capped at mass flow x specific heat x (outlet - sink). In steady state that cap
 * gives P = w (Ta - S) / rise + P / 2, so Ta = S + P x rise / (2 w), and the inlet sits at the sink.
 * The larger of the two values of Ta is the one that holds. The cap wins when w < (17 / 24) L.
 * Example by hand, flow at 50%: 34 / 2 / 0.5 = 34 > 24, so Ta = S + 34 P, and with w^0.8 = 0.5743,
 *   -30 (34 P - 24) - 2.5 (558.15 + 34 P + 553.47 P - 900) = 0, which gives
 *   P = 1574.6 / 2488.7 = 0.6327. (Before the cap: 0.7278.)
 * Decay heat does not change this, because the rules use the total heat.
 *
 * A throwaway model built from the same rules was used to check that the tests can be passed.
 *
 * Step 2.1: the whole file now runs on the frozen Phase 1 stub (stubFixture.ts), because every number
 * worked out above comes from the stub values, and the 2.1 PWR has its own. What the real PWR must do is
 * checked in pwr.test.ts. No check here was changed.
 */
import { describe, expect, test } from 'vitest'
import type {
  CoolantLoopParams,
  EngineInputs,
  EngineSnapshot,
  LimitParams,
  ReactorEngine,
  ReactorPhysics,
  ReadoutId,
  SolidFuelParams,
} from '../../src/data/types'
import { toEngine } from '../../src/data/units'
import { createEngine, FIXED_STEP_S } from '../../src/physics/engine'
import { createKinetics, stepKinetics } from '../../src/physics/kinetics'
import { stubControls, stubPwr } from './stubFixture'

const pwr = stubPwr
/** The stub PWR with no automatic SCRAM, to study the physics beyond the limits. */
const noTrips: ReactorPhysics = { ...pwr, limits: [] }

/** A small PWR with no pumps. Average coolant 562.65 K, 39.5 K above the sink. Rise 63 K. */
const naturalPwr: ReactorPhysics = {
  ...pwr,
  feedback: { fuelPcmPerK: -2.5, coolantPcmPerK: -40 },
  thermal: {
    ratedPowerW: 250e6,
    fuel: { kind: 'solid', temperatureK: 850, heatCapacityJPerK: 3e6, centrelineFactor: 2 },
    cooling: {
      kind: 'loop',
      inletTemperatureK: 531.15,
      outletTemperatureK: 594.15,
      specificHeatJPerKgK: 5400,
      coreHeatCapacityJPerK: 8e6,
      loopTimeS: 60,
      flow: { mode: 'natural', heightM: 10, densityDifferenceKgPerM3: 120 },
    },
    sinkTemperatureK: 523.15,
  },
  limits: [],
  inputRatesPerS: { rodWithdrawal: 0.02, load: 0.05 },
  referenceInputs: { rodWithdrawal: 0.7, load: 1 },
}

/** Hot lead with a freezing point, and no pressure or boiling point. Rankine cycle at its cap. */
const hotLoop: ReactorPhysics = {
  ...pwr,
  feedback: { fuelPcmPerK: -1, coolantPcmPerK: -1 },
  thermal: {
    ratedPowerW: 700e6,
    fuel: { kind: 'solid', temperatureK: 1100, heatCapacityJPerK: 1e7, centrelineFactor: 1.5 },
    cooling: {
      kind: 'loop',
      inletTemperatureK: 693,
      outletTemperatureK: 813,
      freezingTemperatureK: 600.6,
      specificHeatJPerKgK: 145,
      coreHeatCapacityJPerK: 2e7,
      loopTimeS: 40,
      flow: {
        mode: 'pumped',
        pumpTimeConstantS: 5,
        pressureLossPa: 1.5e5,
        heightM: 3,
        densityDifferenceKgPerM3: 150,
      },
    },
    sinkTemperatureK: 620,
  },
  power: {
    cycle: 'steam-rankine',
    carnotFraction: 0.72,
    maxEfficiency: 0.42,
    coldTemperatureK: 303.15,
  },
  limits: [],
  inputRatesPerS: {},
  referenceInputs: { rodWithdrawal: 0.6, coolantFlow: 1, load: 1 },
}

type Watch = (snapshot: EngineSnapshot) => void

/** Run for a time, with a snapshot after every `every` steps. */
function run(
  engine: ReactorEngine,
  forS: number,
  inputs: EngineInputs = {},
  watch?: Watch,
  every = 1,
): EngineSnapshot {
  const steps = Math.round(forS / FIXED_STEP_S)
  for (let i = 1; i <= steps; i++) {
    engine.step(FIXED_STEP_S, inputs)
    if (watch && i % every === 0) watch(engine.snapshot())
  }
  return engine.snapshot()
}

const read = (snapshot: EngineSnapshot, id: ReadoutId): number => {
  const value = snapshot.readouts[id]
  if (value === undefined) throw new Error(`no readout "${id}"`)
  return value
}
const powerOf = (snapshot: EngineSnapshot) => read(snapshot, 'thermalPowerFraction')
const inletOf = (snapshot: EngineSnapshot) => read(snapshot, 'coolantInletTemperature')
const outletOf = (snapshot: EngineSnapshot) => read(snapshot, 'coolantOutletTemperature')
const averageOf = (snapshot: EngineSnapshot) => (inletOf(snapshot) + outletOf(snapshot)) / 2

/** Numbers that follow straight from the data. */
function constants(physics: ReactorPhysics) {
  const loop = physics.thermal.cooling as CoolantLoopParams
  const fuel = physics.thermal.fuel as SolidFuelParams
  const averageK = (loop.inletTemperatureK + loop.outletTemperatureK) / 2
  const riseK = loop.outletTemperatureK - loop.inletTemperatureK
  const ratedW = physics.thermal.ratedPowerW
  return {
    loop,
    fuel,
    averageK,
    riseK,
    ratedW,
    sinkK: physics.thermal.sinkTemperatureK,
    /** Rated mass flow, kg/s. */
    massFlow: ratedW / (loop.specificHeatJPerKgK * riseK),
    /** Water outside the core, J/K. */
    loopJPerK: (ratedW / riseK) * loop.loopTimeS,
    /** flow^3 = this x power, with g = 9.81 m/s2. */
    buoyancy:
      loop.flow.mode === 'natural'
        ? 1
        : (9.81 * loop.flow.heightM * loop.flow.densityDifferenceKgPerM3) /
          loop.flow.pressureLossPa,
  }
}

interface Steady {
  readonly power: number
  readonly flow: number
  readonly inletK: number
  readonly outletK: number
  readonly fuelK: number
}

/** Solve the rules at the top of this file. `extraPcm` is what rods and boron add. */
function steady(physics: ReactorPhysics, inputs: EngineInputs, extraPcm = 0): Steady {
  const c = constants(physics)
  const { fuelPcmPerK, coolantPcmPerK } = physics.feedback
  const load = inputs.load ?? 1
  const sinkK =
    c.sinkK + (inputs.inletTemperatureK ?? c.loop.inletTemperatureK) - c.loop.inletTemperatureK
  const at = (power: number) => {
    const pump = c.loop.flow.mode === 'natural' ? 0 : (inputs.coolantFlow ?? 1)
    const flow = Math.max(pump, Math.cbrt(c.buoyancy * power))
    // The heat sink cap (step 1.7): the larger of the two, see the top of this file.
    const averageK = sinkK + power * Math.max((c.averageK - c.sinkK) / load, c.riseK / 2 / flow)
    const fuelK = averageK + ((c.fuel.temperatureK - c.averageK) * power) / flow ** 0.8
    const half = (c.riseK * power) / flow / 2
    return { power, flow, averageK, fuelK, inletK: averageK - half, outletK: averageK + half }
  }
  let low = 1e-9
  let high = 10
  for (let i = 0; i < 100; i++) {
    const middle = (low + high) / 2
    const { fuelK, averageK } = at(middle)
    const pcm =
      extraPcm +
      fuelPcmPerK * (fuelK - c.fuel.temperatureK) +
      coolantPcmPerK * (averageK - c.averageK)
    if (pcm > 0) low = middle
    else high = middle
  }
  return at((low + high) / 2)
}

/** The decay heat share at the reference point: Way-Wigner at 1 s. */
const decayShare = (operatingS: number) => 0.0622 * (1 - (1 + operatingS) ** -0.2)
const wayWigner = (tS: number, operatingS: number) =>
  0.0622 * (tS ** -0.2 - (tS + operatingS) ** -0.2)

const decayOf = (snapshot: EngineSnapshot, physics: ReactorPhysics) =>
  read(snapshot, 'decayHeat') / physics.thermal.ratedPowerW

/** No NaN anywhere, and nothing infinite except the period. */
function expectHealthy(snapshot: EngineSnapshot) {
  for (const [id, value] of Object.entries(snapshot.readouts)) {
    if (id === 'period') expect(value, id).not.toBeNaN()
    else expect(Number.isFinite(value), `${id} is ${value} at ${snapshot.timeS} s`).toBe(true)
  }
  for (const [id, value] of Object.entries(snapshot.reactivityPcm)) {
    expect(Number.isFinite(value), `reactivity ${id} is ${value}`).toBe(true)
  }
  expect(snapshot.fissionFraction).toBeGreaterThanOrEqual(0)
  expect(read(snapshot, 'thermalPower')).toBeGreaterThan(0)
  expect(read(snapshot, 'decayHeat')).toBeGreaterThan(0)
  expect(read(snapshot, 'coolantFlow')).toBeGreaterThan(0)
  expect(read(snapshot, 'fuelTemperature')).toBeGreaterThan(273)
  expect(inletOf(snapshot)).toBeGreaterThan(273)
  expect(snapshot.rodWithdrawal).toBeGreaterThanOrEqual(0)
  expect(snapshot.rodWithdrawal).toBeLessThanOrEqual(1)
}

const sliders = stubControls.controls.flatMap((control) =>
  control.kind === 'slider'
    ? [
        {
          input: control.input,
          min: toEngine(control.min, control.unit),
          max: toEngine(control.max, control.unit),
        },
      ]
    : [],
)

const LONG = 120_000

describe('the engine at the reference point', () => {
  test('the fixed timestep suits 60 frames a second', () => {
    expect(FIXED_STEP_S).toBeGreaterThan(0)
    expect(FIXED_STEP_S).toBeLessThanOrEqual(1 / 60)
  })

  test('starts with every PWR readout at its value from the data', () => {
    const snapshot = createEngine(pwr).snapshot()
    // Centreline: 582.15 + 2.2 x 317.85 = 1281.42 K. Efficiency: 0.68 x (1 - 303.15 / 599.15) = 0.33594.
    // Electrical: 3400 MW x 0.33594 = 1142.2 MW. Decay heat: 0.0622 x (1 - 0.03166) = 0.060231.
    const expected: Partial<Record<ReadoutId, number>> = {
      thermalPower: 3400e6,
      thermalPowerFraction: 1,
      electricalPower: 1142.2e6,
      efficiency: 0.33594,
      fuelTemperature: 900,
      fuelCentrelineTemperature: 1281.42,
      coolantInletTemperature: 565.15,
      coolantOutletTemperature: 599.15,
      pressure: 15.5e6,
      coolantFlow: 1,
      decayHeat: 0.060231 * 3400e6,
      boilingMargin: 18.85,
    }
    for (const [id, value] of Object.entries(expected)) {
      const got = read(snapshot, id as ReadoutId)
      expect(Math.abs(got / value - 1), `${id} is ${got}`).toBeLessThan(1e-4)
    }
    expect(read(snapshot, 'reactivity')).toBeCloseTo(0, 9)
    expect(read(snapshot, 'period')).toBe(Infinity)
    expect(snapshot.timeS).toBe(0)
    expect(snapshot.fissionFraction).toBeCloseTo(1, 12)
    expect(snapshot.rodWithdrawal).toBe(0.7)
    expect(snapshot.shutdownRodWithdrawal).toBe(1)
    expect(snapshot.turbineFlowFraction).toBeCloseTo(1, 12)
    expect(snapshot.scram).toBeNull()
    expect(snapshot.activeActions).toEqual([])
  })

  test('leaves out readouts that do not apply', () => {
    const { readouts } = createEngine(pwr).snapshot()
    for (const id of ['moderatorTemperature', 'voidFraction', 'freezingMargin', 'heatPipeLoad']) {
      expect(readouts).not.toHaveProperty(id)
    }
    const lead = createEngine(hotLoop).snapshot()
    expect(lead.readouts).not.toHaveProperty('pressure')
    expect(lead.readouts).not.toHaveProperty('boilingMargin')
    expect(read(lead, 'freezingMargin')).toBeCloseTo(92.4, 6)
  })

  test.each([
    ['stub PWR', pwr],
    ['pump-free PWR', naturalPwr],
    ['hot loop', hotLoop],
  ])('%s: holds 100%% power for 10 minutes', (_name, physics) => {
    let worst = 0
    const end = run(createEngine(physics), 600, physics.referenceInputs, (snapshot) => {
      worst = Math.max(worst, Math.abs(powerOf(snapshot) - 1))
      expect(read(snapshot, 'period')).toBe(Infinity)
    }, 100) // prettier-ignore
    expect(worst).toBeLessThan(0.0001) // The criterion is 1%. It starts in balance, so ask for more.
    expect(end.scram).toBeNull()
    expect(end.timeS).toBeCloseTo(600, 6)
    const c = constants(physics)
    expect(inletOf(end)).toBeCloseTo(c.loop.inletTemperatureK, 2)
    expect(outletOf(end)).toBeCloseTo(c.loop.outletTemperatureK, 2)
    expect(read(end, 'fuelTemperature')).toBeCloseTo(c.fuel.temperatureK, 1)
  })
})

describe('the snapshot and the engine object', () => {
  test('a snapshot is new each time, plain, and does not change later', () => {
    const engine = createEngine(pwr)
    run(engine, 1, { load: 0.5 })
    engine.scram('manual')
    const first = engine.snapshot()
    const copy = structuredClone(first)
    const second = engine.snapshot()
    expect(second).not.toBe(first)
    expect(second.readouts).not.toBe(first.readouts)
    expect(second.reactivityPcm).not.toBe(first.reactivityPcm)
    expect(second).toEqual(first)
    run(engine, 5)
    expect(first).toEqual(copy)
  })

  test('two engines do not share anything', () => {
    const a = createEngine(pwr)
    const b = createEngine(pwr)
    a.scram('manual')
    run(a, 10, { load: 0.3 })
    run(b, 10)
    expect(powerOf(b)).toBeCloseTo(1, 9)
    expect(b.snapshot().scram).toBeNull()

    function powerOf(engine: ReactorEngine) {
      return read(engine.snapshot(), 'thermalPowerFraction')
    }
  })

  test('works with frozen data and does not change the inputs', () => {
    const freeze = <T>(value: T): T => {
      if (value && typeof value === 'object') Object.values(value).forEach(freeze)
      return Object.freeze(value)
    }
    const engine = createEngine(freeze(structuredClone(pwr)))
    const inputs = freeze({ load: 0.8, boronPpm: 805 })
    run(engine, 5, inputs)
    engine.scram('manual')
    run(engine, 5, inputs)
    engine.reset()
    expectHealthy(engine.snapshot())
  })

  test('a demonstration this reactor does not have does nothing', () => {
    const plain = createEngine(pwr)
    const pressed = createEngine(pwr)
    pressed.setAction('loss-of-flow', true)
    pressed.setAction('void-lesson', true)
    expect(run(pressed, 20, { load: 0.9 })).toEqual(run(plain, 20, { load: 0.9 }))
  })

  test('half the timestep gives nearly the same answer', () => {
    // A load cut, then a SCRAM. This is the pair of changes a user is most likely to make.
    const ride = (dtS: number) => {
      const engine = createEngine(noTrips)
      const seen: number[] = []
      const go = (forS: number, inputs: EngineInputs) => {
        for (let i = Math.round(forS / dtS); i > 0; i--) engine.step(dtS, inputs)
        const s = engine.snapshot()
        seen.push(powerOf(s), inletOf(s), outletOf(s), read(s, 'fuelTemperature'))
      }
      go(5, { load: 0.5 })
      go(25, { load: 0.5 })
      engine.scram('manual')
      for (const forS of [1, 1, 3, 20]) go(forS, { load: 0.5 })
      return seen
    }
    const whole = ride(FIXED_STEP_S)
    ride(FIXED_STEP_S / 2).forEach((value, i) => {
      expect(Math.abs(value / whole[i]! - 1)).toBeLessThan(0.01)
    })
  })
})

describe('steady states from the heat path rules', () => {
  const cases: [string, ReactorPhysics, EngineInputs, number][] = [
    // The last number is the power worked out by hand or by the solver above, as a fraction of rated.
    ['flow 110%', noTrips, { coolantFlow: 1.1 }, 1.0385],
    // These three changed in step 1.7 because of the heat sink cap (0.7278, 0.4303 and 0.3844 before).
    ['flow 75%, just above the cap', noTrips, { coolantFlow: 0.75 }, 0.8845],
    ['flow 50%', noTrips, { coolantFlow: 0.5 }, 0.6328],
    ['flow 20%', noTrips, { coolantFlow: 0.2 }, 0.2791],
    ['pumps off', noTrips, { coolantFlow: 0 }, 0.194],
    ['load 105%', noTrips, { load: 1.05 }, 1.0242],
    ['load 50%', noTrips, { load: 0.5 }, 0.6687],
    ['load 20%', noTrips, { load: 0.2 }, 0.3354],
    ['inlet slider 302 °C', noTrips, { inletTemperatureK: 575.15 }, 0.7936],
    ['inlet slider 272 °C', noTrips, { inletTemperatureK: 545.15 }, 1.4128],
    ['boron 850 ppm', noTrips, { boronPpm: 850 }, 0.746],
    ['boron 770 ppm', noTrips, { boronPpm: 770 }, 1.1524],
    ['boron 600 ppm', noTrips, { boronPpm: 600 }, 2.0161],
    ['flow 20% and load 20%', noTrips, { coolantFlow: 0.2, load: 0.2 }, 0.2323],
    ['pump-free PWR, load 50%', naturalPwr, { load: 0.5 }, 0.5719],
    ['pump-free PWR, load 25%', naturalPwr, { load: 0.25 }, 0.3115],
    ['hot loop, flow 60% and load 70%', hotLoop, { coolantFlow: 0.6, load: 0.7 }, 0.6795],
  ]

  test.each(cases)(
    '%s',
    (_name, physics, inputs, power) => {
      const boron = (inputs.boronPpm ?? 800) - 800
      const expected = steady(physics, inputs, boron * (physics.feedback.linearPcm?.boronPpm ?? 0))
      expect(expected.power).toBeCloseTo(power, 3)

      const end = run(createEngine(physics), 2400, inputs)
      const c = constants(physics)
      // 0.2% of rated and 0.3 K: what is left of the slowest changes after 40 minutes.
      expect(Math.abs(powerOf(end) - expected.power)).toBeLessThan(0.002)
      expect(Math.abs(read(end, 'coolantFlow') - expected.flow)).toBeLessThan(0.001)
      expect(Math.abs(inletOf(end) - expected.inletK)).toBeLessThan(0.3)
      expect(Math.abs(outletOf(end) - expected.outletK)).toBeLessThan(0.3)
      expect(Math.abs(read(end, 'fuelTemperature') - expected.fuelK)).toBeLessThan(0.6)

      // Heat made = heat removed within 0.1%.
      expect(Math.abs(end.turbineFlowFraction / powerOf(end) - 1)).toBeLessThan(0.001)
      // Power = mass flow x specific heat x temperature rise.
      const carried =
        read(end, 'coolantFlow') *
        c.massFlow *
        c.loop.specificHeatJPerKgK *
        (outletOf(end) - inletOf(end))
      expect(Math.abs(carried / read(end, 'thermalPower') - 1)).toBeLessThan(0.001)
      expect(Math.abs(read(end, 'reactivity'))).toBeLessThan(1)
    },
    LONG,
  )

  test('the rated mass flow of the stub PWR is about 17,500 kg/s', () => {
    expect(constants(pwr).massFlow).toBeCloseTo(3400e6 / (5700 * 34), 6)
  })
})

describe('energy balance during changes', () => {
  const load = { load: 0.4 }
  const cases: [string, ReactorPhysics, EngineInputs][] = [
    ['load cut', noTrips, load],
    ['flow cut', noTrips, { coolantFlow: 0.3 }],
    ['pumps off', noTrips, { coolantFlow: 0 }],
    ['rods in', noTrips, { rodWithdrawal: 0.4 }],
    ['boron out', noTrips, { boronPpm: 700 }],
    ['hotter sink', noTrips, { inletTemperatureK: 575.15 }],
    ['pump-free load cut', naturalPwr, load],
    ['hot loop load cut', hotLoop, load],
  ]

  test.each(cases)(
    '%s: the heat that stays inside warms the fuel, the core water and the loop',
    (_name, physics, inputs) => {
      const c = constants(physics)
      const stored = (s: EngineSnapshot) =>
        c.fuel.heatCapacityJPerK * read(s, 'fuelTemperature') +
        c.loop.coreHeatCapacityJPerK * averageOf(s) +
        c.loopJPerK * inletOf(s)
      const engine = createEngine(physics)
      let last = engine.snapshot()
      const startJ = stored(last)
      const startFuelK = read(last, 'fuelTemperature')
      const startInletK = inletOf(last)
      const conductance = c.ratedW / (c.fuel.temperatureK - c.averageK)
      const net = (s: EngineSnapshot) => (powerOf(s) - s.turbineFlowFraction) * c.ratedW
      const toFuel = (s: EngineSnapshot) =>
        powerOf(s) * c.ratedW -
        conductance * read(s, 'coolantFlow') ** 0.8 * (read(s, 'fuelTemperature') - averageOf(s))
      const toLoop = (s: EngineSnapshot) =>
        ((read(s, 'coolantFlow') * (outletOf(s) - inletOf(s))) / c.riseK - s.turbineFlowFraction) *
        c.ratedW
      let netJ = 0
      let fuelJ = 0
      let loopJ = 0
      let timeS = 0
      for (const forS of [5, 15, 40, 120]) {
        run(engine, forS, inputs, (now) => {
          netJ += ((net(last) + net(now)) / 2) * FIXED_STEP_S
          fuelJ += ((toFuel(last) + toFuel(now)) / 2) * FIXED_STEP_S
          loopJ += ((toLoop(last) + toLoop(now)) / 2) * FIXED_STEP_S
          last = now
        })
        timeS += forS
        // The margin is 0.1% of the heat made at rated power, or 0.1 s of it if that is more. The
        // sums use one value for each step, so they can be late by a step or so.
        const marginJ = c.ratedW * Math.max(0.1, 0.001 * timeS)
        expect(Math.abs(stored(last) - startJ - netJ)).toBeLessThan(marginJ)
        expect(
          Math.abs(c.fuel.heatCapacityJPerK * (read(last, 'fuelTemperature') - startFuelK) - fuelJ),
        ).toBeLessThan(marginJ)
        expect(Math.abs(c.loopJPerK * (inletOf(last) - startInletK) - loopJ)).toBeLessThan(marginJ)
      }
    },
    LONG,
  )

  test('after a SCRAM, heat removal carries on by the same rule, with its cap', () => {
    const c = constants(noTrips)
    const engine = createEngine(noTrips)
    engine.scram('manual')
    const stored = (s: EngineSnapshot) =>
      c.fuel.heatCapacityJPerK * read(s, 'fuelTemperature') +
      c.loop.coreHeatCapacityJPerK * averageOf(s) +
      c.loopJPerK * inletOf(s)
    // Step 1.7: the rule, capped at mass flow x specific heat x (outlet - sink).
    const removed = (s: EngineSnapshot) =>
      Math.min(
        (averageOf(s) - c.sinkK) / (c.averageK - c.sinkK),
        (read(s, 'coolantFlow') * (outletOf(s) - c.sinkK)) / c.riseK,
      )
    const net = (s: EngineSnapshot) => (powerOf(s) - removed(s)) * c.ratedW
    let last = engine.snapshot()
    const startJ = stored(last)
    let netJ = 0
    run(engine, 120, {}, (now) => {
      netJ += ((net(last) + net(now)) / 2) * FIXED_STEP_S
      last = now
    })
    expect(stored(last)).toBeLessThan(startJ)
    expect(Math.abs(stored(last) - startJ - netJ)).toBeLessThan(0.12 * c.ratedW)
  })
})

describe('flow', () => {
  test('pumps run down and speed up with their time constant', () => {
    // 0.5 + 0.5 / e = 0.6839 after 10 s, and 0.5 + 0.5 / e^2 = 0.5677 after 20 s.
    const engine = createEngine(noTrips)
    expect(read(run(engine, 10, { coolantFlow: 0.5 }), 'coolantFlow')).toBeCloseTo(0.6839, 2)
    expect(read(run(engine, 10, { coolantFlow: 0.5 }), 'coolantFlow')).toBeCloseTo(0.5677, 2)
    run(engine, 100, { coolantFlow: 0.5 })
    expect(read(run(engine, 10), 'coolantFlow')).toBeCloseTo(0.8161, 2)
  })

  test('with the pumps off after a SCRAM, decay heat drives the flow', () => {
    // flow^3 = power x 75 x 9.81 x 10 / 6e5 = 0.01226 x power. At 1.5% power: 5.7% flow.
    const engine = createEngine(pwr)
    engine.scram('manual')
    for (const forS of [60, 60, 480, 1200]) {
      const s = run(engine, forS, { coolantFlow: 0 })
      const expected = Math.cbrt(constants(pwr).buoyancy * powerOf(s))
      expect(Math.abs(read(s, 'coolantFlow') / expected - 1)).toBeLessThan(0.02)
      expectHealthy(s)
      // The core stays cool: no hotter than at full power, and no boiling.
      expect(read(s, 'fuelTemperature')).toBeLessThan(900)
      expect(read(s, 'boilingMargin')).toBeGreaterThan(10)
    }
    expect(read(engine.snapshot(), 'coolantFlow')).toBeGreaterThan(0.04)
  })

  test('without pumps, flow always follows the cube root of the heat', () => {
    const engine = createEngine(naturalPwr)
    const check: Watch = (s) =>
      expect(Math.abs(read(s, 'coolantFlow') / Math.cbrt(powerOf(s)) - 1)).toBeLessThan(0.02)
    run(engine, 300, { load: 0.3 }, check, 200)
    engine.scram('manual')
    run(engine, 600, { load: 0.3 }, check, 200)
    expectHealthy(engine.snapshot())
  })
})

describe('inputs', () => {
  test('move at the speed in the data', () => {
    const engine = createEngine(noTrips)
    const c = constants(noTrips)
    const inputs = { rodWithdrawal: 0.6, boronPpm: 780, load: 0.5, inletTemperatureK: 575.15 }
    const s = run(engine, 4, inputs)
    // After 4 s: rods 0.7 - 0.08, boron 800 - 8 (+64 pcm), load 1 - 0.2, sink + 4 K.
    expect(s.rodWithdrawal).toBeCloseTo(0.62, 3)
    expect(s.reactivityPcm.other).toBeCloseTo(64, 0)
    const removed = (0.8 * (averageOf(s) - (c.sinkK + 4))) / (c.averageK - c.sinkK)
    expect(Math.abs(s.turbineFlowFraction - removed)).toBeLessThan(0.005)
    // They stop at the slider, and do not swing past it.
    const later = run(engine, 20, inputs, (now) => {
      expect(now.rodWithdrawal).toBeGreaterThanOrEqual(0.6)
      expect(now.reactivityPcm.other).toBeLessThanOrEqual(160 + 1e-6)
    })
    expect(later.rodWithdrawal).toBeCloseTo(0.6, 9)
    expect(later.reactivityPcm.other).toBeCloseTo(160, 6)
  })

  test('change at once without a speed in the data', () => {
    const engine = createEngine({ ...noTrips, inputRatesPerS: {} })
    engine.step(FIXED_STEP_S, { rodWithdrawal: 0.65, boronPpm: 810 })
    expect(engine.snapshot().rodWithdrawal).toBeCloseTo(0.65, 9)
    expect(engine.snapshot().reactivityPcm.other).toBeCloseTo(-80, 6)
  })

  test('a missing input goes back to the reference value', () => {
    const reference = run(createEngine(pwr), 30, pwr.referenceInputs)
    expect(run(createEngine(pwr), 30, {})).toEqual(reference)
    expect(run(createEngine(pwr), 30, { load: undefined })).toEqual(reference)

    const engine = createEngine(noTrips)
    run(engine, 20, { rodWithdrawal: 0.6, boronPpm: 790 })
    const back = run(engine, 20, { boronPpm: 790 })
    expect(back.rodWithdrawal).toBeCloseTo(0.7, 9)
    expect(back.reactivityPcm.other).toBeCloseTo(80, 6)
  })

  test('inputs this reactor does not have are ignored', () => {
    const unknown = { feedwaterFlow: 0.1, intermediateFlow: 0, failedHeatPipes: 5 }
    expect(run(createEngine(pwr), 30, unknown)).toEqual(run(createEngine(pwr), 30))
  })

  test.each([NaN, Infinity, -Infinity])('%d is ignored, and the last good value stays', (bad) => {
    const good = {
      rodWithdrawal: 0.68,
      boronPpm: 795,
      coolantFlow: 0.9,
      inletTemperatureK: 566.15,
      load: 0.9,
    }
    const steadyHand = createEngine(noTrips)
    const badHand = createEngine(noTrips)
    // At first there is no earlier value, so the reference values stay.
    const allBad = Object.fromEntries(Object.keys(good).map((id) => [id, bad]))
    expect(run(badHand, 5, allBad)).toEqual(run(steadyHand, 5))
    // Give every input time to arrive, then break them all.
    run(steadyHand, 30, good)
    run(badHand, 30, good)
    expect(run(badHand, 30, allBad)).toEqual(run(steadyHand, 30, good))
  })

  test('reactivity that is not a number fails loudly', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const state = createKinetics(pwr.kinetics)
      expect(() => stepKinetics(state, pwr.kinetics, bad, FIXED_STEP_S)).toThrow()
    }
    const broken = { ...pwr, feedback: { ...pwr.feedback, fuelPcmPerK: NaN } }
    expect(() => run(createEngine(broken), 1)).toThrow()
  })
})

describe('direction of every control', () => {
  // Signs of the change in power, inlet, outlet and fuel temperature, from the formulas at the top.
  // More flow: the same heat with a smaller rise, so a warmer inlet and cooler outlet, and fuel that is
  // cooled better. More load: cooler water, so more power. Warmer sink: less power.
  const cases: [string, EngineInputs, [number, number, number, number]][] = [
    ['rods out', { rodWithdrawal: 0.8 }, [1, 1, 1, 1]],
    ['rods in', { rodWithdrawal: 0.6 }, [-1, -1, -1, -1]],
    ['less boron', { boronPpm: 780 }, [1, 1, 1, 1]],
    ['more boron', { boronPpm: 820 }, [-1, -1, -1, -1]],
    ['more flow', { coolantFlow: 1.1 }, [1, 1, -1, -1]],
    ['less flow', { coolantFlow: 0.8 }, [-1, -1, 1, 1]],
    ['more load', { load: 1.05 }, [1, -1, -1, 1]],
    ['less load', { load: 0.8 }, [-1, 1, 1, -1]],
    ['warmer inlet', { inletTemperatureK: 568.15 }, [-1, 1, 1, -1]],
    ['cooler inlet', { inletTemperatureK: 562.15 }, [1, -1, -1, 1]],
  ]
  test.each(cases)(
    '%s',
    (_name, inputs, signs) => {
      const start = createEngine(pwr).snapshot()
      const end = run(createEngine(pwr), 900, inputs)
      expect(end.scram).toBeNull()
      const change = [
        powerOf(end) - powerOf(start),
        inletOf(end) - inletOf(start),
        outletOf(end) - outletOf(start),
        read(end, 'fuelTemperature') - read(start, 'fuelTemperature'),
      ]
      expect(change.map(Math.sign)).toEqual(signs)
      expect(Math.sign(read(end, 'electricalPower') - read(start, 'electricalPower'))).toBe(
        signs[0],
      )
    },
    LONG,
  )

  test('withdrawing rods raises power, and Doppler alone settles it', () => {
    // No coolant feedback. Then P - 1 = rods / (2.5 x (24 + 317.85)) = rods / 854.6.
    const physics = { ...noTrips, feedback: { fuelPcmPerK: -2.5, coolantPcmPerK: 0 } }
    const engine = createEngine(physics)
    const rising = run(engine, 10, { rodWithdrawal: 0.8 })
    expect(powerOf(rising)).toBeGreaterThan(1.03)
    run(engine, 900, { rodWithdrawal: 0.8 })
    const before = engine.snapshot()
    const after = run(engine, 300, { rodWithdrawal: 0.8 })
    expect(Math.abs(powerOf(after) - powerOf(before))).toBeLessThan(0.001)
    expect(after.reactivityPcm.rods).toBeGreaterThan(50)
    expect(powerOf(after) - 1).toBeCloseTo(after.reactivityPcm.rods / 854.6, 2)
    expect(after.reactivityPcm.fuel).toBeCloseTo(-after.reactivityPcm.rods, 0)
  })
})

describe('slider limits', () => {
  /** Positions that settle below the SCRAM levels, so moving there should not shut the reactor down. */
  const ordinary: EngineInputs[] = [
    { rodWithdrawal: 0 },
    { rodWithdrawal: 0.8 },
    { rodWithdrawal: 1 },
    { boronPpm: 775 },
    { boronPpm: 1000 },
    { coolantFlow: 0.2 },
    { coolantFlow: 0.5 },
    { coolantFlow: 1.1 },
    { inletTemperatureK: 559.15 },
    { inletTemperatureK: 575.15 },
    { load: 0.2 },
    { load: 0.6 },
    { load: 1.05 },
  ]
  test.each(ordinary)(
    'moving straight to %o does not trip the reactor',
    (inputs) => {
      const engine = createEngine(pwr)
      expect(run(engine, 300, inputs).scram).toBeNull()
      // And straight back.
      expect(run(engine, 300).scram).toBeNull()
      expect(powerOf(run(engine, 900))).toBeCloseTo(1, 2)
    },
    LONG,
  )

  const corners = Array.from({ length: 2 ** sliders.length }, (_, bits): EngineInputs =>
    Object.fromEntries(
      sliders.map(({ input, min, max }, i) => [input, (bits >> i) & 1 ? max : min]),
    ),
  )

  // Split into parts of 8 corners, so that no one test runs for long (step 1.7). Every corner is still
  // run with every variant, for the same time and with the same checks.
  const variants: [string, ReactorPhysics][] = [
    ['with limits', pwr],
    ['without limits', noTrips],
    ['without limits or input speeds', { ...noTrips, inputRatesPerS: {} }],
  ]
  const PART = 8
  const parts = variants.flatMap(([name, physics]) =>
    Array.from({ length: corners.length / PART }, (_, part) => ({ name, physics, part })),
  )
  test('the corner parts cover every corner', () => {
    expect(corners.length % PART).toBe(0)
    expect(new Set(corners.map((corner) => JSON.stringify(corner))).size).toBe(2 ** sliders.length)
  })
  test.each(parts)(
    'every corner stays healthy $name, part $part',
    ({ physics, part }) => {
      for (const corner of corners.slice(part * PART, (part + 1) * PART)) {
        const engine = createEngine(physics)
        run(engine, 2, corner, expectHealthy, 10)
        run(engine, 148, corner, expectHealthy, 400)
        engine.scram('manual')
        run(engine, 60, corner, expectHealthy, 400)
      }
    },
    LONG,
  )

  test('jumping between corners stays healthy', () => {
    const engine = createEngine({ ...noTrips, inputRatesPerS: {} })
    // Steps of 11 visit all 32 corners in a mixed order.
    for (let i = 0; i < 64; i++) {
      run(engine, i % 2 ? 7 : 0.5, corners[(i * 11) % corners.length], expectHealthy, 20)
    }
    const back = run(engine, 1800)
    expect(powerOf(back)).toBeCloseTo(1, 2)
  }, 120_000)

  test('a long shutdown with the pumps off never divides by zero', () => {
    const engine = createEngine(noTrips)
    const off = { rodWithdrawal: 0, boronPpm: 1000, coolantFlow: 0, load: 0.2 }
    run(engine, 3600, off, expectHealthy, 20_000)
  }, 120_000)

  test('a sudden boron change past prompt critical is stopped by Doppler', () => {
    // 800 to 600 ppm at once is +1600 pcm, against a beta of 650. For a burst with no heat loss, the
    // fuel warms by about 2 (reactivity - beta) / Doppler = 2 x 950 / 2.5 = 760 K, so to about 1660 K.
    // Half as much again allows for delayed neutrons and for the size of the timestep. Holding
    // reactivity still for a whole step would give many times this.
    const engine = createEngine({ ...noTrips, inputRatesPerS: {} })
    let hottest = 0
    run(engine, 20, { boronPpm: 600 }, (s) => {
      expectHealthy(s)
      hottest = Math.max(hottest, read(s, 'fuelTemperature'))
    })
    expect(hottest).toBeGreaterThan(1400)
    expect(hottest).toBeLessThan(900 + 1.5 * 760)
  })
})

describe('SCRAM', () => {
  test('meets the criteria: fission under 10% in 5 s, total heat under 10% in 10 s', () => {
    const engine = createEngine(pwr)
    run(engine, 10)
    engine.scram('manual')
    const at5 = run(engine, 5)
    expect(at5.fissionFraction).toBeLessThan(0.1)
    expect(at5.fissionFraction).toBeGreaterThan(0.01) // Delayed neutrons keep it going for a while.
    expect(powerOf(run(engine, 5))).toBeLessThan(0.1)
    expect(engine.snapshot().scram).toEqual({ atTimeS: expect.closeTo(10, 6), cause: 'manual' })
  })

  test.each([
    ['high power', { boronPpm: 775 }],
    ['low flow and load', { coolantFlow: 0.2, load: 0.5 }],
    ['rods already in', { rodWithdrawal: 0 }],
  ])('also works from %s', (_name, inputs) => {
    const engine = createEngine(noTrips)
    run(engine, 120, inputs)
    engine.scram('manual')
    expect(run(engine, 5, inputs).fissionFraction).toBeLessThan(0.1)
    expect(powerOf(run(engine, 5, inputs))).toBeLessThan(0.1)
  })

  test('puts every rod in within the drop time, whatever the slider says', () => {
    const engine = createEngine(pwr)
    engine.scram('manual')
    const halfway = run(engine, 1.25)
    expect(halfway.shutdownRodWithdrawal).toBeGreaterThan(0.2)
    expect(halfway.shutdownRodWithdrawal).toBeLessThan(0.8)
    const down = run(engine, 1.25 + FIXED_STEP_S)
    expect(down.rodWithdrawal).toBe(0)
    expect(down.shutdownRodWithdrawal).toBe(0)
    const full = down.reactivityPcm.rods
    expect(full).toBeLessThan(-5000 - 750) // More than half of the 1500 pcm was out.
    // The slider cannot pull them out again.
    const later = run(engine, 60, { rodWithdrawal: 1 })
    expect(later.rodWithdrawal).toBe(0)
    expect(later.shutdownRodWithdrawal).toBe(0)
    expect(later.reactivityPcm.rods).toBe(full)
  })

  test('a second SCRAM changes nothing', () => {
    const once = createEngine(pwr)
    const twice = createEngine(pwr)
    for (const engine of [once, twice]) {
      run(engine, 5)
      engine.scram('manual')
      run(engine, 30)
    }
    twice.scram('power')
    twice.scram('manual')
    expect(twice.snapshot().scram?.cause).toBe('manual')
    expect(run(twice, 60)).toEqual(run(once, 60))
  })

  test('the turbine stops, and so does the electricity', () => {
    const engine = createEngine(pwr)
    const start = engine.snapshot()
    engine.scram('manual')
    // With a time constant of 5 s: 37% after 5 s, and less because the water also cools.
    const at5 = run(engine, 5)
    for (const part of [
      at5.turbineFlowFraction,
      read(at5, 'electricalPower') / read(start, 'electricalPower'),
    ]) {
      expect(part).toBeGreaterThan(0.1)
      expect(part).toBeLessThan(0.4)
    }
    expect(read(at5, 'efficiency') / read(start, 'efficiency')).toBeCloseTo(Math.exp(-1), 1)
    const at40 = run(engine, 35)
    expect(at40.turbineFlowFraction).toBeLessThan(0.001)
    expect(read(at40, 'electricalPower') / read(start, 'electricalPower')).toBeLessThan(0.001)
    expect(read(at40, 'efficiency')).toBeLessThan(0.001)
    // The heat is still carried away, so the water settles close to the sink.
    expect(averageOf(run(engine, 600)) - 558.15).toBeLessThan(1)
  })
})

describe('decay heat', () => {
  /** Rods worth ten times the core, in 0.01 s. Fission falls to 0.0065 / 10 = 0.07% at once. */
  const suddenStop = (operatingTimeS: number): ReactorPhysics => ({
    ...noTrips,
    operatingTimeS,
    rods: { worthPcm: 1500, shutdownWorthPcm: 1e6, scramTimeS: 0.01 },
  })

  test.each([2.6e6, 3.15e7, 1.6e8])(
    'follows Way-Wigner when fission stops at once, after %d s at power',
    (operatingTimeS) => {
      const physics = suddenStop(operatingTimeS)
      const engine = createEngine(physics)
      expect(decayOf(engine.snapshot(), physics)).toBeCloseTo(decayShare(operatingTimeS), 9)
      engine.scram('manual')
      let atS = 0
      let last = Infinity
      for (const t of [1, 2, 4, 7, 10, 20, 40, 70, 100, 200, 400, 1000, 2000, 4000]) {
        const now = decayOf(run(engine, t - atS), physics)
        atS = t
        expect(Math.abs(now / wayWigner(t, operatingTimeS) - 1), `${t} s`).toBeLessThan(0.05)
        expect(now).toBeLessThan(last)
        last = now
      }
    },
    LONG,
  )

  test('is still within 5% after 24 hours', () => {
    // Made faster in step 1.7: fixed steps for the first 10 minutes, then steps of 1 s (before: fixed
    // steps for an hour, then 0.1 s). After 10 minutes the fastest decay heat group left is slow, so the
    // larger step does not change the answer. The test proves that itself: at 1 hour the 1 s path
    // must agree with an engine that used the fixed step all the way, to 1 part in a million.
    const physics = suddenStop(3.15e7)
    const fixed = createEngine(physics)
    const engine = createEngine(physics)
    fixed.scram('manual')
    engine.scram('manual')
    run(fixed, 3600)
    run(engine, 600)
    let atS = 600
    const stepTo = (endS: number) => {
      for (; atS < endS - 0.5; atS += 1) engine.step(1, {})
    }
    stepTo(3600)
    expect(engine.snapshot().timeS).toBeCloseTo(3600, 6)
    expect(
      Math.abs(decayOf(engine.snapshot(), physics) / decayOf(fixed.snapshot(), physics) - 1),
    ).toBeLessThan(1e-6)
    for (const hours of [1, 2, 6, 12, 24]) {
      stepTo(hours * 3600)
      const s = engine.snapshot()
      expect(s.timeS).toBeCloseTo(hours * 3600, 1)
      const expected = wayWigner(hours * 3600, 3.15e7)
      expect(Math.abs(decayOf(s, physics) / expected - 1), `${hours} h`).toBeLessThan(0.05)
    }
  }, 120_000)

  /**
   * Way-Wigner for any history of the fission rate. After a short pulse of fission, decay heat falls as
   * -dW/dt, so decay heat is the sum over the past of fission x (-dW/dt). W is held flat for the first
   * second, as the rules say. Fission was at 1 for the whole operating time before the start.
   */
  function expectedDecay(fission: readonly number[], stepS: number, operatingS: number): number {
    const w = (t: number) => wayWigner(Math.max(1, t), operatingS)
    const endS = fission.length * stepS
    return fission.reduce(
      (sum, f, i) => sum + f * (w(endS - (i + 1) * stepS) - w(endS - i * stepS)),
      w(endS),
    )
  }

  const everyS = 0.05
  const histories: [string, (engine: ReactorEngine) => void, EngineInputs][] = [
    ['a real SCRAM', (engine) => engine.scram('manual'), {}],
    ['a slow shutdown with rods and boron', () => {}, { rodWithdrawal: 0, boronPpm: 1000 }],
    ['a cut to part load', () => {}, { load: 0.3 }],
  ]
  test.each(histories)(
    'follows the fission rate in %s',
    (_name, start, inputs) => {
      const engine = createEngine(noTrips)
      const fission: number[] = []
      start(engine)
      for (const t of [1, 3, 10, 30, 100, 300, 1000]) {
        run(
          engine,
          t - engine.snapshot().timeS,
          inputs,
          (s) => fission.push(s.fissionFraction),
          Math.round(everyS / FIXED_STEP_S),
        )
        const expected = expectedDecay(fission, everyS, pwr.operatingTimeS)
        const got = decayOf(engine.snapshot(), noTrips)
        // 5% for the fit, and 2% because the rule holds the first second flat and a set of groups cannot.
        expect(Math.abs(got / expected - 1), `${t} s: ${got} for ${expected}`).toBeLessThan(0.07)
      }
    },
    LONG,
  )

  test('stays after a slow shutdown with the rods, without a SCRAM', () => {
    const engine = createEngine(pwr)
    const s = run(engine, 600, { rodWithdrawal: 0, boronPpm: 1000 })
    expect(s.scram).toBeNull()
    expect(s.fissionFraction).toBeLessThan(0.001)
    // Way-Wigner at 10 minutes is 1.54%. Fission took a minute to fade, so a little more is left.
    expect(decayOf(s, pwr)).toBeGreaterThan(0.0146)
    expect(decayOf(s, pwr)).toBeLessThan(0.018)
  })

  test('is part of the total heat, and goes up with power', () => {
    const engine = createEngine(noTrips)
    const d = decayShare(pwr.operatingTimeS)
    let last = 0
    run(engine, 600, { boronPpm: 770 }, (s) => {
      const decay = decayOf(s, noTrips)
      expect(powerOf(s)).toBeCloseTo((1 - d) * s.fissionFraction + decay, 9)
      expect(read(s, 'thermalPower')).toBeCloseTo(powerOf(s) * 3400e6, -2)
      if (s.timeS > 30) expect(decay).toBeGreaterThanOrEqual(last)
      last = decay
    }, 200) // prettier-ignore
    expect(last).toBeGreaterThan(d * 1.02)
  })
})

describe('period', () => {
  test('is the time for the fission rate to change by a factor of e', () => {
    const engine = createEngine(noTrips)
    const check = (forS: number, inputs: EngineInputs) => {
      run(engine, forS - FIXED_STEP_S, inputs)
      const before = engine.snapshot().fissionFraction
      const now = run(engine, FIXED_STEP_S, inputs)
      const measured = FIXED_STEP_S / Math.log(now.fissionFraction / before)
      expect(Math.abs(read(now, 'period') / measured - 1)).toBeLessThan(0.05)
      return read(now, 'period')
    }
    expect(check(5, { boronPpm: 780 })).toBeGreaterThan(0)
    run(engine, 600)
    engine.scram('manual')
    expect(check(1, {})).toBeLessThan(0)
    expect(check(30, {})).toBeLessThan(0)
    // Long after a SCRAM the longest-lived group rules: 1 / 0.0124 = 81 s.
    const late = check(370, {})
    expect(late).toBeLessThan(-70)
    expect(late).toBeGreaterThan(-95)
  })
})

describe('power conversion', () => {
  test('efficiency is the Carnot fraction of the outlet temperature', () => {
    const seen: [outletK: number, efficiency: number][] = []
    for (const inputs of [
      { load: 0.2 },
      { boronPpm: 900 },
      { boronPpm: 770 },
      { coolantFlow: 0.5 },
      {},
    ]) {
      const s = run(createEngine(noTrips), 600, inputs)
      const limit = 1 - 303.15 / outletOf(s)
      const efficiency = read(s, 'efficiency')
      expect(efficiency).toBeCloseTo(0.68 * limit, 6)
      expect(efficiency).toBeLessThan(limit)
      // Electrical power = heat removed x efficiency.
      const electrical = s.turbineFlowFraction * 3400e6 * efficiency
      expect(Math.abs(read(s, 'electricalPower') / electrical - 1)).toBeLessThan(1e-6)
      seen.push([outletOf(s), efficiency])
    }
    seen.sort(([a], [b]) => a - b)
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i]![1]).toBeGreaterThan(seen[i - 1]![1])
    }
  })

  test('respects its cap', () => {
    // 0.72 x (1 - 303.15 / 813) = 0.4515, above the cap of 0.42.
    const s = createEngine(hotLoop).snapshot()
    expect(read(s, 'efficiency')).toBeCloseTo(0.42, 9)
    expect(read(s, 'electricalPower')).toBeCloseTo(0.42 * 700e6, 0)
  })
})

describe('automatic SCRAM', () => {
  const only = (limit: LimitParams): ReactorPhysics => ({ ...pwr, limits: [limit] })
  const cases: [LimitParams, EngineInputs, ReactorPhysics?][] = [
    [pwr.limits[0]!, { boronPpm: 700 }],
    [
      // 1281 K at the start.
      {
        id: 'fuel-temperature',
        readout: 'fuelCentrelineTemperature',
        direction: 'above',
        amber: 1290,
        red: 1300,
        scram: 1310,
      },
      { boronPpm: 770 },
    ],
    [
      {
        id: 'outlet-temperature',
        readout: 'coolantOutletTemperature',
        direction: 'above',
        amber: 600,
        red: 601,
        scram: 602,
      },
      { load: 0.3 },
    ],
    [
      {
        id: 'boiling-margin',
        readout: 'boilingMargin',
        direction: 'below',
        amber: 18,
        red: 17,
        scram: 16,
      },
      { load: 0.3 },
    ],
    [
      // 92.4 K at the start.
      {
        id: 'freezing-margin',
        readout: 'freezingMargin',
        direction: 'below',
        amber: 90,
        red: 85,
        scram: 80,
      },
      { coolantFlow: 0.4 },
      hotLoop,
    ],
  ]

  test.each(cases)('$id: trips when the level is crossed, and says why', (limit, inputs, base) => {
    const engine = createEngine(base ? { ...base, limits: [limit] } : only(limit))
    const beyond = (value: number) =>
      limit.direction === 'above' ? value > limit.scram! : value < limit.scram!
    let crossedAtS = Infinity
    const end = run(engine, 120, inputs, (s) => {
      if (beyond(read(s, limit.readout))) crossedAtS = Math.min(crossedAtS, s.timeS)
      if (s.scram === null) expect(crossedAtS).toBe(Infinity)
    })
    expect(end.scram?.cause).toBe(limit.id)
    expect(Math.abs(end.scram!.atTimeS - crossedAtS)).toBeLessThan(2.5 * FIXED_STEP_S)
    expect(end.fissionFraction).toBeLessThan(0.1)
    expect(end.rodWithdrawal).toBe(0)
  })

  test('amber and red alone do not trip', () => {
    const warning: LimitParams = {
      id: 'power',
      readout: 'thermalPowerFraction',
      direction: 'above',
      amber: 1.01,
      red: 1.02,
    }
    expect(run(createEngine(only(warning)), 120, { boronPpm: 770 }).scram).toBeNull()
    const high = { ...warning, scram: 3 }
    expect(run(createEngine(only(high)), 120, { boronPpm: 770 }).scram).toBeNull()
  })

  test('the first limit crossed is the cause, and later ones do not replace it', () => {
    const engine = createEngine(pwr)
    run(engine, 60, { boronPpm: 600 })
    const first = engine.snapshot().scram
    expect(first?.cause).toBe('power')
    expect(run(engine, 300, { boronPpm: 600, coolantFlow: 0.2, load: 0.2 }).scram).toEqual(first)
  })
})

describe('reset', () => {
  const ride = (engine: ReactorEngine) => {
    const first = run(engine, 10, { rodWithdrawal: 0.72 })
    engine.scram('manual')
    return [first, run(engine, 30, { load: 0.5 })]
  }

  test('after a SCRAM gives the same engine as a new one', () => {
    const fresh = createEngine(pwr)
    const used = createEngine(pwr)
    run(used, 100, { rodWithdrawal: 0.4, boronPpm: 850, coolantFlow: 0.3, load: 0.4 })
    used.scram('manual')
    run(used, 300, { coolantFlow: 0, inletTemperatureK: 570, load: NaN })
    used.reset()
    expect(used.snapshot()).toEqual(fresh.snapshot())
    expect(used.snapshot().timeS).toBe(0)
    expect(used.snapshot().scram).toBeNull()
    expect(ride(used)).toEqual(ride(fresh))
  })

  test('forgets the last good inputs', () => {
    const used = createEngine(pwr)
    run(used, 30, { load: 0.5 })
    used.reset()
    expect(run(used, 30, { load: NaN })).toEqual(run(createEngine(pwr), 30))
  })

  test('works after a burst and more than once', () => {
    const engine = createEngine({ ...noTrips, inputRatesPerS: {} })
    for (let i = 0; i < 3; i++) {
      run(engine, 1, { boronPpm: 600 })
      engine.scram('manual')
      run(engine, 1)
      engine.reset()
      expect(powerOf(run(engine, 60))).toBeCloseTo(1, 9)
      expect(engine.snapshot().scram).toBeNull()
    }
  })
})

/** Added after reading the commit under test. */
describe('cases added after reading the engine', () => {
  test.each([4e-7, 1e-7])(
    'a fast core (generation time %d s) survives a jump past prompt critical',
    (promptGenerationTimeS) => {
      // Power doubles in microseconds here, so feedback must act many times inside one fixed step.
      // The burst bound does not depend on the generation time: 900 + 1.5 x 760 K again.
      const engine = createEngine({
        ...noTrips,
        inputRatesPerS: {},
        kinetics: { ...pwr.kinetics, promptGenerationTimeS },
      })
      let hottest = 0
      run(engine, 10, { boronPpm: 600 }, (s) => {
        expectHealthy(s)
        hottest = Math.max(hottest, read(s, 'fuelTemperature'))
      })
      expect(hottest).toBeGreaterThan(1400)
      expect(hottest).toBeLessThan(900 + 1.5 * 760)
      // Power settles near 200%, which the limits of a real design would not allow. So compare with the
      // power just before the SCRAM, not with rated power.
      const before = engine.snapshot().fissionFraction
      engine.scram('manual')
      expect(run(engine, 5, { boronPpm: 600 }).fissionFraction).toBeLessThan(0.1 * before)
    },
  )

  test('a burst of fission after a long shutdown never gives negative decay heat', () => {
    // One group has a negative share, so this is worth a check. Stop fission for a day, so that little
    // decay heat is left to hide behind, and then let a burst through: rods out and no boron.
    const engine = createEngine({ ...noTrips, inputRatesPerS: {} })
    for (let i = 0; i < 864_000; i++) engine.step(0.1, { rodWithdrawal: 0, boronPpm: 1000 })
    const low = decayOf(engine.snapshot(), noTrips)
    expect(low).toBeLessThan(0.006)
    let least = Infinity
    let peak = 0
    run(engine, 60, { rodWithdrawal: 1, boronPpm: 0 }, (s) => {
      least = Math.min(least, decayOf(s, noTrips))
      peak = Math.max(peak, s.fissionFraction)
    })
    expect(peak).toBeGreaterThan(10)
    expect(least).toBeGreaterThan(0.9 * low)
  }, 120_000)

  const loop = pwr.thermal.cooling as CoolantLoopParams
  const boiling = { latentHeatJPerKg: 1.5e6, voidFraction: 0.4, exitQuality: 0.14 }
  const unsupported: [string, ReactorPhysics][] = [
    ['a boiling core', { ...pwr, thermal: { ...pwr.thermal, cooling: { ...loop, boiling } } }],
    ['void feedback', { ...pwr, feedback: { ...pwr.feedback, voidPcmPerPercent: 20 } }],
    ['moderator feedback', { ...pwr, feedback: { ...pwr.feedback, moderatorPcmPerK: 5 } }],
    [
      'fuel salt',
      { ...pwr, thermal: { ...pwr.thermal, fuel: { kind: 'liquid', coreTransitTimeS: 8 } } },
    ],
    ['a demonstration', { ...pwr, actions: ['loss-of-flow'] }],
    [
      'an input with no model',
      { ...pwr, referenceInputs: { ...pwr.referenceInputs, feedwaterFlow: 1 } },
    ],
  ]
  test.each(unsupported)('%s is refused until it has a model', (_name, physics) => {
    expect(() => createEngine(physics)).toThrow()
  })
})
