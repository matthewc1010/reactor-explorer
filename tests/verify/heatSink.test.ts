/**
 * Independent tests for step 1.7, the engine part. Written from the criteria in ROADMAP.md and the
 * rules in src/data/types.ts (commit f928cd4) before the engine change was read.
 *
 * Criterion: heat removed never cools the water below the heat sink, and the snapshot gives the
 * engine's current inputs.
 *
 * The rule (types.ts, ThermalParams): in a coolant loop, heat removed is never more than
 *   core mass flow x specific heat x (outlet - sink).
 * With w the core flow as a fraction of rated, the rated mass flow is rated power / (cp x rise0), so
 * as a fraction of rated power the cap is
 *   w x (outlet - sink) / rise0,     rise0 = outlet0 - inlet0 = 34 K for the stub PWR.
 * The heat removed is visible in the snapshot: turbineFlowFraction = heat removed / rated power (before
 * a SCRAM). The sink is the data value shifted by (inlet input - inlet reference).
 *
 * Why the inlet can never go below the sink: the loop water is one mixed volume with heat capacity C.
 * C dTin/dt = m cp (Tout - Tin) - Q. With Q <= m cp (Tout - S), C dTin/dt >= m cp (S - Tin), so once
 * Tin >= S it stays there. With an explicit step the same holds as long as m cp dt / C < 1, which is
 * true here (w x 0.005 / 10). So the margin used below is only for rounding: 0.001 K.
 *
 * Steady state with the cap binding (worked by hand, the same as the header of engine.test.ts):
 *   P = w (Ta + 17 P / w - S) / 34  gives  Ta = S + 17 P / w, so the inlet Ta - 17 P / w = S exactly.
 * The cap binds when 17 / w > 24 / L, that is w < 0.708 L. Powers (bisection on the same formulas):
 *   flow 50% 0.6327, flow 20% 0.2791, pumps off 0.1940 at 13.35% flow (natural circulation),
 *   flow 75% 0.8845 with the inlet at 559.33 K (cap not binding, so the inlet stays above the sink).
 */
import { describe, expect, test } from 'vitest'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import type {
  CoolantLoopParams,
  EngineInputs,
  EngineSnapshot,
  ReactorEngine,
  ReactorPhysics,
  ReadoutId,
} from '../../src/data/types'
import { createEngine, FIXED_STEP_S } from '../../src/physics/engine'

const pwr = pwrData.physics
const noTrips: ReactorPhysics = { ...pwr, limits: [] }

/** A hot lead loop (the same as in engine.test.ts). 133 K from average to sink, rise 120 K. */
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

const LONG = 120_000
/** Rounding only. See the top of the file. */
const SINK_MARGIN_K = 0.001
/**
 * Heat removed may be read one step out of step with the temperatures. In these runs the outlet moves
 * by well under 0.1 K a step against 40 K or more of (outlet - sink), so 0.2% of rated is plenty.
 */
const CAP_MARGIN = 0.002

type Watch = (snapshot: EngineSnapshot) => void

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

const loopOf = (physics: ReactorPhysics) => physics.thermal.cooling as CoolantLoopParams

/** The sink the engine is using now: the data value shifted by the inlet input it is using now. */
function sinkOf(physics: ReactorPhysics, snapshot: EngineSnapshot): number {
  const loop = loopOf(physics)
  const input = snapshot.inputs.inletTemperatureK
  const shift = input === undefined ? 0 : input - loop.inletTemperatureK
  return physics.thermal.sinkTemperatureK + shift
}

/** The checks of the criterion, for one snapshot. */
function expectAboveSink(physics: ReactorPhysics, s: EngineSnapshot) {
  const loop = loopOf(physics)
  const sinkK = sinkOf(physics, s)
  const inletK = read(s, 'coolantInletTemperature')
  expect(inletK, `inlet ${inletK} K, sink ${sinkK} K at ${s.timeS} s`).toBeGreaterThanOrEqual(
    sinkK - SINK_MARGIN_K,
  )
  if (s.scram === null) {
    const rise0 = loop.outletTemperatureK - loop.inletTemperatureK
    const cap = (read(s, 'coolantFlow') * (read(s, 'coolantOutletTemperature') - sinkK)) / rise0
    expect(s.turbineFlowFraction, `heat removed over the cap at ${s.timeS} s`).toBeLessThanOrEqual(
      cap + CAP_MARGIN,
    )
  }
}

describe('heat removed never cools the water below the heat sink', () => {
  const flows = [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.9, 1, 1.1]

  test.each(flows)(
    'flow %d of rated, full load: holds all the way from the reference point',
    (coolantFlow) => {
      const engine = createEngine(noTrips)
      run(engine, 600, { coolantFlow }, (s) => expectAboveSink(noTrips, s), 10)
    },
    LONG,
  )

  test.each([
    { coolantFlow: 0.2, load: 0.2 },
    { coolantFlow: 0.3, load: 1.05 },
    { coolantFlow: 0.2, load: 1.05, inletTemperatureK: 545.15 },
    { coolantFlow: 0.2, load: 1.05, inletTemperatureK: 575.15 },
    { coolantFlow: 0.5, inletTemperatureK: 545.15 },
    { coolantFlow: 0.5, inletTemperatureK: 575.15 },
  ])(
    'with other sliders at their ends: %o',
    (inputs) => {
      const engine = createEngine(noTrips)
      run(engine, 600, inputs, (s) => expectAboveSink(noTrips, s), 10)
    },
    LONG,
  )

  test(
    'during a sudden flow drop, checked at every step, with the real limits',
    () => {
      // Pumps run down with a 10 s time constant. The stub PWR keeps its automatic SCRAM here, so a
      // trip on the way is allowed, and the inlet must still stay above the sink after it.
      for (const coolantFlow of [0.2, 0]) {
        const engine = createEngine(pwr)
        run(engine, 120, { coolantFlow }, (s) => expectAboveSink(pwr, s))
        run(engine, 300, { coolantFlow }, (s) => expectAboveSink(pwr, s), 20)
      }
    },
    LONG,
  )

  test(
    'during a flow drop at the same time as a load rise and a cold sink',
    () => {
      const engine = createEngine(noTrips)
      const inputs = { coolantFlow: 0.2, load: 1.05, inletTemperatureK: 545.15 }
      run(engine, 300, inputs, (s) => expectAboveSink(noTrips, s))
    },
    LONG,
  )

  test(
    'after a SCRAM with the pumps on and with the pumps off',
    () => {
      // Without the cap, the rule (T - sink) / 24 K would take out more than the flow can carry once
      // fission stops, so this is where the cap matters most.
      for (const coolantFlow of [1, 0.5, 0]) {
        const engine = createEngine(noTrips)
        engine.scram('manual')
        run(engine, 60, { coolantFlow }, (s) => expectAboveSink(noTrips, s))
        run(engine, 1200, { coolantFlow }, (s) => expectAboveSink(noTrips, s), 100)
      }
    },
    LONG,
  )

  test(
    'in another loop design (hot lead) at low flow',
    () => {
      // Cap binds when 60 / w > 133 / L, that is w < 0.45 L.
      const engine = createEngine(hotLoop)
      run(engine, 600, { coolantFlow: 0.2 }, (s) => expectAboveSink(hotLoop, s), 10)
      engine.scram('manual')
      run(engine, 600, { coolantFlow: 0.2 }, (s) => expectAboveSink(hotLoop, s), 10)
    },
    LONG,
  )

  test.each([
    // flow, power by hand, inlet by hand (K)
    [0.75, 0.8845, 559.33],
    [0.5, 0.6328, 558.15],
    [0.2, 0.2791, 558.15],
    [0, 0.194, 558.15],
  ])(
    'flow %d settles where the hand working says: power %d, inlet %d K',
    (coolantFlow, power, inletK) => {
      const end = run(createEngine(noTrips), 2400, { coolantFlow })
      expect(Math.abs(read(end, 'thermalPowerFraction') - power)).toBeLessThan(0.002)
      expect(Math.abs(read(end, 'coolantInletTemperature') - inletK)).toBeLessThan(0.1)
      // Heat made = heat removed.
      expect(
        Math.abs(end.turbineFlowFraction / read(end, 'thermalPowerFraction') - 1),
      ).toBeLessThan(0.001)
    },
    LONG,
  )

  test(
    'the cap changes nothing at the reference point',
    () => {
      const start = createEngine(pwr).snapshot()
      expect(read(start, 'thermalPowerFraction')).toBeCloseTo(1, 9)
      expect(read(start, 'coolantInletTemperature')).toBeCloseTo(565.15, 6)
      const end = run(createEngine(pwr), 600)
      expect(Math.abs(read(end, 'thermalPowerFraction') - 1)).toBeLessThan(0.001)
      expect(end.turbineFlowFraction).toBeCloseTo(1, 3)
    },
    LONG,
  )
})

describe('the snapshot gives the engine its current inputs', () => {
  test('at the start they are the reference inputs', () => {
    expect(createEngine(pwr).snapshot().inputs).toEqual(pwr.referenceInputs)
  })

  test(
    'they lag the targets at the input rates in the data',
    () => {
      // Rates in the stub PWR: rods 0.02/s, boron 2 ppm/s, inlet 1 K/s, load 0.05/s. Flow has no rate,
      // so the flow input changes at once and the pumps follow with their own time constant.
      //   t (s)       2       4       6       12      60
      //   rods        0.66    0.62    0.58    0.50    0.50   (0.7 down to 0.5, reached at 10 s)
      //   boron       804     808     812     824     900    (800 up to 900, reached at 50 s)
      //   load        0.90    0.80    0.70    0.60    0.60   (1 down to 0.6, reached at 8 s)
      //   inlet (K)   567.15  569.15  570.15  570.15  570.15 (565.15 up to 570.15, reached at 5 s)
      const targets = {
        rodWithdrawal: 0.5,
        boronPpm: 900,
        coolantFlow: 0.5,
        inletTemperatureK: 570.15,
        load: 0.6,
      }
      const at = (tS: number, from: number, to: number, rate: number) =>
        to > from ? Math.min(to, from + rate * tS) : Math.max(to, from - rate * tS)
      const engine = createEngine(noTrips)
      engine.step(FIXED_STEP_S, targets)
      expect(engine.snapshot().inputs.coolantFlow).toBeCloseTo(0.5, 9)
      let timeS = FIXED_STEP_S
      for (const untilS of [2, 4, 6, 12, 60]) {
        const s = run(engine, untilS - timeS, targets)
        timeS = untilS
        const { inputs } = s
        // One step of each rate is allowed for where the step falls.
        expect(Math.abs(inputs.rodWithdrawal! - at(timeS, 0.7, 0.5, 0.02))).toBeLessThan(
          1e-4 + 1e-9,
        )
        expect(Math.abs(inputs.boronPpm! - at(timeS, 800, 900, 2))).toBeLessThan(0.01 + 1e-9)
        expect(Math.abs(inputs.load! - at(timeS, 1, 0.6, 0.05))).toBeLessThan(2.5e-4 + 1e-9)
        expect(Math.abs(inputs.inletTemperatureK! - at(timeS, 565.15, 570.15, 1))).toBeLessThan(
          0.005 + 1e-9,
        )
        expect(inputs.coolantFlow).toBeCloseTo(0.5, 9)
        // Outside a SCRAM the rods are where the rod input says.
        expect(s.rodWithdrawal).toBeCloseTo(inputs.rodWithdrawal!, 9)
        // Nothing else appears.
        expect(Object.keys(inputs).sort()).toEqual(Object.keys(pwr.referenceInputs).sort())
      }
    },
    LONG,
  )

  test('inputs this reactor does not use are left out', () => {
    const engine = createEngine(pwr)
    run(engine, 1, { failedHeatPipes: 3, feedwaterFlow: 0.5, load: 0.9 })
    const { inputs } = engine.snapshot()
    expect(inputs.failedHeatPipes).toBeUndefined()
    expect(inputs.feedwaterFlow).toBeUndefined()
    expect(inputs.load).toBeLessThan(1)
  })

  test('a kept snapshot keeps its inputs', () => {
    const engine = createEngine(pwr)
    const first = engine.snapshot()
    const copy = { ...first.inputs }
    run(engine, 5, { rodWithdrawal: 0.6, load: 0.8 })
    expect(first.inputs).toEqual(copy)
    expect(engine.snapshot().inputs).not.toEqual(copy)
  })

  test('a reset takes them back to the reference inputs', () => {
    const engine = createEngine(pwr)
    run(engine, 10, { rodWithdrawal: 0.6, boronPpm: 820, load: 0.8, inletTemperatureK: 567.15 })
    engine.reset()
    expect(engine.snapshot().inputs).toEqual(pwr.referenceInputs)
  })
})
