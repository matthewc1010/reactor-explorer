import { describe, expect, test } from 'vitest'
import { pwr as pwrData } from '../data/reactors/pwr'
import { physics as pwr } from '../data/reactors/pwr/physics'
import type {
  CoolantLoopParams,
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  ReactorEngine,
  ReactorPhysics,
  ReadoutId,
} from '../data/types'
import { toEngine } from '../data/units'
import { createEngine, FIXED_STEP_S } from './engine'

const loop = pwr.thermal.cooling as CoolantLoopParams
const riseK = loop.outletTemperatureK - loop.inletTemperatureK
const betaPcm = 1e5 * pwr.kinetics.beta.reduce((sum, beta) => sum + beta, 0)

/** The same reactor with no automatic SCRAM, to watch feedback act alone. */
const noTrips: ReactorPhysics = { ...pwr, limits: [] }

/** Inputs jump, to test a sudden change. */
const sudden: ReactorPhysics = { ...noTrips, inputRatesPerS: {} }

/** The same core in a loop with no pumps, where buoyancy makes the rated flow at full power. */
const noPumps: ReactorPhysics = {
  ...noTrips,
  thermal: {
    ...pwr.thermal,
    cooling: { ...loop, flow: { mode: 'natural', heightM: 10, densityDifferenceKgPerM3: 75 } },
  },
  referenceInputs: { rodWithdrawal: 0.7, boronPpm: 800, inletTemperatureK: 565.15, load: 1 },
}

/** Way-Wigner decay heat as a fraction of rated power. */
function wayWigner(timeS: number): number {
  return 0.0622 * (timeS ** -0.2 - (timeS + pwr.operatingTimeS) ** -0.2)
}

function run(
  engine: ReactorEngine,
  durationS: number,
  inputs: EngineInputs = pwr.referenceInputs,
  stepS = FIXED_STEP_S,
): EngineSnapshot {
  const steps = Math.round(durationS / stepS)
  for (let i = 0; i < steps; i++) engine.step(stepS, inputs)
  return engine.snapshot()
}

function read(snapshot: EngineSnapshot, id: ReadoutId): number {
  const value = snapshot.readouts[id]
  if (value === undefined) throw new Error(`no readout ${id}`)
  return value
}

function expectFinite(snapshot: EngineSnapshot) {
  for (const [id, value] of Object.entries(snapshot.readouts)) {
    if (id === 'period') expect(value).not.toBeNaN()
    else expect(Number.isFinite(value), id).toBe(true)
  }
  expect(Number.isFinite(snapshot.reactivityPcm.total)).toBe(true)
  expect(snapshot.fissionFraction).toBeGreaterThan(0)
}

describe('steady state', () => {
  test('starts at the reference point', () => {
    const start = createEngine(pwr).snapshot()
    expect(start).toMatchObject({
      timeS: 0,
      fissionFraction: 1,
      rodWithdrawal: 0.7,
      shutdownRodWithdrawal: 1,
      turbineFlowFraction: 1,
      scram: null,
      activeActions: [],
    })
    expect(start.reactivityPcm.total).toBe(0)
    expect(read(start, 'thermalPowerFraction')).toBeCloseTo(1, 12)
    expect(read(start, 'fuelCentrelineTemperature')).toBeCloseTo(582.15 + 2.2 * 317.85, 9)
    expect(read(start, 'period')).toBe(Infinity)
    expect(read(start, 'pressure')).toBe(15.5e6)
    expect(read(start, 'boilingMargin')).toBeCloseTo(18.85, 9)
  })

  test('holds 100% for 10 minutes', () => {
    const engine = createEngine(pwr)
    for (let minute = 0; minute < 10; minute++) {
      const now = run(engine, 60)
      expect(Math.abs(read(now, 'thermalPowerFraction') - 1)).toBeLessThan(1e-9)
      expect(read(now, 'period')).toBe(Infinity)
      expect(read(now, 'fuelTemperature')).toBeCloseTo(900, 6)
    }
    expect(engine.snapshot().scram).toBeNull()
    expect(engine.snapshot().timeS).toBeCloseTo(600, 6)
  })

  test('has every readout that the PWR shows', () => {
    const { readouts } = createEngine(pwr).snapshot()
    for (const { id } of pwrData.controls.readouts) expect(readouts[id], id).toBeDefined()
    expect(readouts).not.toHaveProperty('voidFraction')
    expect(readouts).not.toHaveProperty('moderatorTemperature')
  })

  test.each<[string, EngineInputs]>([
    ['reference', {}],
    ['low load', { load: 0.6 }],
    ['low flow', { coolantFlow: 0.6 }],
    ['cooler inlet', { inletTemperatureK: 560 }],
    ['rods in a little', { rodWithdrawal: 0.6 }],
  ])('heat made = heat removed = mass flow x specific heat x rise: %s', (_name, change) => {
    const now = run(createEngine(noTrips), 1800, { ...pwr.referenceInputs, ...change })
    const heatW = read(now, 'thermalPower')
    const ratedFlow = pwr.thermal.ratedPowerW / (loop.specificHeatJPerKgK * riseK)
    const massFlow = ratedFlow * read(now, 'coolantFlow')
    const rise = read(now, 'coolantOutletTemperature') - read(now, 'coolantInletTemperature')
    const removedW = now.turbineFlowFraction * pwr.thermal.ratedPowerW
    expect(Math.abs(removedW / heatW - 1)).toBeLessThan(1e-3)
    expect(Math.abs((massFlow * loop.specificHeatJPerKgK * rise) / heatW - 1)).toBeLessThan(1e-3)
  })
})

describe('SCRAM', () => {
  test('cuts fission power in 5 s and total heat in 10 s, then follows Way-Wigner', () => {
    const engine = createEngine(pwr)
    engine.scram('manual')
    const at5 = run(engine, 5)
    expect(at5.fissionFraction).toBeLessThan(0.1)
    expect(at5.rodWithdrawal).toBe(0)
    expect(at5.shutdownRodWithdrawal).toBe(0)
    const at10 = run(engine, 5)
    expect(read(at10, 'thermalPowerFraction')).toBeLessThan(0.1)

    let now = at10
    for (const timeS of [10, 60, 600, 3600, 4 * 3600]) {
      // After 10 minutes nothing changes fast, so 1 s steps keep the test quick. They give the same
      // decay heat as the fixed step to 8 figures at 1 hour and at 4 hours.
      now = run(engine, timeS - now.timeS, pwr.referenceInputs, timeS > 600 ? 1 : FIXED_STEP_S)
      const share = read(now, 'decayHeat') / pwr.thermal.ratedPowerW
      // The formula is for fission that stops at once. The delayed neutrons add a little heat here.
      expect(share / wayWigner(timeS), `${timeS} s`).toBeGreaterThan(0.95)
      expect(share / wayWigner(timeS), `${timeS} s`).toBeLessThan(1.1)
    }
    expect(now.fissionFraction).toBeLessThan(1e-4)
    expect(now.scram).toEqual({ atTimeS: 0, cause: 'manual' })
  })

  test('trips the turbine with a time constant of 5 s, while heat removal carries on', () => {
    const engine = createEngine(pwr)
    engine.scram('manual')
    const efficiency = (hotK: number) => 0.68 * (1 - 303.15 / hotK)
    const driving = (now: EngineSnapshot) => {
      const inletK = read(now, 'coolantInletTemperature')
      return ((inletK + read(now, 'coolantOutletTemperature')) / 2 - 558.15) / 24
    }
    let now = engine.snapshot()
    for (const timeS of [1, 5, 20]) {
      now = run(engine, timeS - now.timeS)
      const left = Math.exp(-timeS / 5)
      const hotK = read(now, 'coolantOutletTemperature')
      expect(now.turbineFlowFraction).toBeCloseTo(left * driving(now), 9)
      expect(read(now, 'efficiency')).toBeCloseTo(left * efficiency(hotK), 9)
      const electrical = now.turbineFlowFraction * efficiency(hotK)
      expect(read(now, 'electricalPower') / pwr.thermal.ratedPowerW).toBeCloseTo(electrical, 9)
    }
    now = run(engine, 600)
    expect(now.turbineFlowFraction).toBeLessThan(1e-9)
    expect(driving(now)).toBeCloseTo(read(now, 'thermalPowerFraction'), 3)
  })

  test('decay heat also stays after a slow shutdown with the rods and boron', () => {
    const engine = createEngine(pwr)
    const inputs = { ...pwr.referenceInputs, rodWithdrawal: 0, boronPpm: 1000 }
    // Rods and boron reach their targets in 100 s. After that, 1 s steps keep the test quick.
    run(engine, 300, inputs)
    const now = run(engine, 3300, inputs, 1)
    expect(now.scram).toBeNull()
    expect(now.fissionFraction).toBeLessThan(0.01)
    const share = read(now, 'decayHeat') / pwr.thermal.ratedPowerW
    expect(share).toBeGreaterThan(wayWigner(3600))
    expect(share).toBeLessThan(0.03)
  })

  test('the first cause stays, and the rods stay in', () => {
    const engine = createEngine(pwr)
    run(engine, 1)
    engine.scram('manual')
    run(engine, 5)
    engine.scram('power')
    const now = run(engine, 5, { ...pwr.referenceInputs, rodWithdrawal: 1 })
    expect(now.scram!.cause).toBe('manual')
    expect(now.scram!.atTimeS).toBeCloseTo(1, 9)
    expect(now.rodWithdrawal).toBe(0)
  })

  test('crossing a limit starts one and records the cause', () => {
    const engine = createEngine(pwr)
    const now = run(engine, 60, { ...pwr.referenceInputs, boronPpm: 600 })
    expect(now.scram!.cause).toBe('power')
    expect(now.fissionFraction).toBeLessThan(0.1)
  })

  // The PWR slider stops at 20% flow, and the stub has no low flow limit, so this is the engine alone.
  test.each([true, false])(
    'natural circulation carries the heat with the pumps off, SCRAM %s',
    (withScram) => {
      const engine = createEngine(noTrips)
      if (withScram) engine.scram('manual')
      const now = run(engine, 1800, { ...pwr.referenceInputs, coolantFlow: 0 })
      const heat = read(now, 'thermalPowerFraction')
      const buoyancy = (75 * 9.80665 * 10) / 6e5
      expect(read(now, 'coolantFlow') ** 3).toBeCloseTo(heat * buoyancy, 9)
      // Heat removed, from the water temperature, because a SCRAM stops the turbine. Flow is so low
      // that the cap acts: the water gives up all its heat down to the sink temperature. Decay heat
      // still falls slowly, so the inlet is not quite steady.
      const inletK = read(now, 'coolantInletTemperature')
      const outletK = read(now, 'coolantOutletTemperature')
      expect(inletK).toBeCloseTo(558.15, 3)
      expect((read(now, 'coolantFlow') * (outletK - 558.15)) / riseK / heat).toBeCloseTo(1, 2)
      expect(((inletK + outletK) / 2 - 558.15) / 24).toBeGreaterThan(heat)
      expect(read(now, 'boilingMargin')).toBeGreaterThan(5)
      if (withScram) expect(heat).toBeLessThan(0.02)
      else expect(heat).toBeLessThan(0.6)
    },
  )

  test('reset goes back to a clean start', () => {
    const engine = createEngine(pwr)
    const start = engine.snapshot()
    run(engine, 30, { rodWithdrawal: 1, boronPpm: 700, load: 0.5 })
    engine.scram('manual')
    run(engine, 30)
    engine.reset()
    expect(engine.snapshot()).toEqual(start)
    expect(read(run(engine, 60), 'thermalPowerFraction')).toBeCloseTo(1, 9)
  })
})

describe('feedback', () => {
  test('withdrawing rods raises power, and Doppler settles it', () => {
    const engine = createEngine(pwr)
    const inputs = { ...pwr.referenceInputs, rodWithdrawal: 0.8 }
    expect(run(engine, 5, inputs).fissionFraction).toBeGreaterThan(1.02)
    const settled = run(engine, 1200, inputs)
    expect(settled.fissionFraction).toBeGreaterThan(1.02)
    expect(settled.fissionFraction).toBeLessThan(1.3)
    expect(settled.scram).toBeNull()
    expect(Math.abs(settled.reactivityPcm.total)).toBeLessThan(0.1)
    expect(settled.reactivityPcm.fuel).toBeLessThan(0)
    const later = run(engine, 300, inputs)
    // The slowest decay heat groups are still filling, so power drifts by a few parts in 100,000.
    expect(later.fissionFraction / settled.fissionFraction).toBeCloseTo(1, 3)
  })

  // Above prompt critical at once: +1600 pcm for a thermal design, and for a fast one.
  test.each([
    [2e-5, 1e-5],
    [4e-7, 1e-6],
  ])(
    'fuel temperature stops a prompt critical rise, generation time %d s',
    (promptGenerationTimeS, fineStepS) => {
      const design = { ...sudden, kinetics: { ...pwr.kinetics, promptGenerationTimeS } }
      const inputs = { ...pwr.referenceInputs, boronPpm: 600 }
      const trace = (stepS: number) => {
        const engine = createEngine(design)
        let peak = 0
        for (let i = 0; i < Math.round(0.1 / stepS); i++) {
          engine.step(stepS, inputs)
          peak = Math.max(peak, engine.snapshot().fissionFraction)
        }
        return { peak, end: engine.snapshot() }
      }
      const normal = trace(FIXED_STEP_S)
      const fine = trace(fineStepS)
      expectFinite(normal.end)
      // Nordheim-Fuchs: a short burst adds twice the fuel temperature that cancels the excess.
      const burstK = (2 * (1600 - betaPcm)) / 2.5
      const riseK = read(normal.end, 'fuelTemperature') - 900
      expect(riseK).toBeGreaterThan(0.9 * burstK)
      expect(riseK).toBeLessThan(1.35 * burstK)
      expect(fine.peak).toBeGreaterThan(100)
      expect(normal.end.fissionFraction).toBeLessThan(fine.peak / 10)
      const fineRiseK = read(fine.end, 'fuelTemperature') - 900
      expect(Math.abs(riseK / fineRiseK - 1)).toBeLessThan(0.02)
    },
  )

  test('halving the step changes a SCRAM and a load change by less than 1%', () => {
    const whole = createEngine(pwr)
    const half = createEngine(pwr)
    for (let i = 0; i < 12_000; i++) {
      const inputs = { ...pwr.referenceInputs, load: i < 6000 ? 0.8 : 1 }
      if (i === 8000) for (const engine of [whole, half]) engine.scram('manual')
      whole.step(FIXED_STEP_S, inputs)
      half.step(FIXED_STEP_S / 2, inputs)
      half.step(FIXED_STEP_S / 2, inputs)
      if (i % 20 === 0) {
        const change = half.snapshot().fissionFraction / whole.snapshot().fissionFraction - 1
        expect(Math.abs(change)).toBeLessThan(0.01)
      }
    }
  })
})

describe('every PWR control', () => {
  /** Change in each value, long after a small move of one control. */
  function effect(change: EngineInputs) {
    const now = run(createEngine(noTrips), 1200, { ...pwr.referenceInputs, ...change })
    return {
      power: read(now, 'thermalPowerFraction') - 1,
      electrical:
        read(now, 'electricalPower') - read(createEngine(pwr).snapshot(), 'electricalPower'),
      fuel: read(now, 'fuelTemperature') - 900,
      inlet: read(now, 'coolantInletTemperature') - loop.inletTemperatureK,
      outlet: read(now, 'coolantOutletTemperature') - loop.outletTemperatureK,
    }
  }

  test.each<[string, EngineInputs, EngineInputs]>([
    ['rods', { rodWithdrawal: 0.75 }, { rodWithdrawal: 0.65 }],
    ['boron', { boronPpm: 790 }, { boronPpm: 810 }],
  ])('%s: more reactivity gives more power and hotter fuel and coolant', (_name, up, down) => {
    for (const [change, sign] of [
      [effect(up), 1],
      [effect(down), -1],
    ] as const) {
      expect(change.power * sign).toBeGreaterThan(0.005)
      expect(change.electrical * sign).toBeGreaterThan(0)
      expect(change.fuel * sign).toBeGreaterThan(1)
      expect(change.outlet * sign).toBeGreaterThan(0.1)
    }
  })

  test('flow: less flow gives less power, and a larger temperature rise', () => {
    const low = effect({ coolantFlow: 0.8 })
    expect(low.power).toBeLessThan(-0.01)
    expect(low.outlet - low.inlet).toBeGreaterThan(1)
    const high = effect({ coolantFlow: 1.1 })
    expect(high.power).toBeGreaterThan(0.005)
    expect(high.outlet - high.inlet).toBeLessThan(-1)
  })

  test('inlet temperature: a warmer inlet gives less power', () => {
    const warm = effect({ inletTemperatureK: 570.15 })
    expect(warm.inlet).toBeGreaterThan(2)
    expect(warm.power).toBeLessThan(-0.05)
    const cool = effect({ inletTemperatureK: 560.15 })
    expect(cool.inlet).toBeLessThan(-2)
    expect(cool.power).toBeGreaterThan(0.05)
  })

  test('load: more load cools the water, and power follows', () => {
    const high = effect({ load: 1.05 })
    expect(high.power).toBeGreaterThan(0.01)
    expect(high.inlet).toBeLessThan(0)
    const low = effect({ load: 0.8 })
    expect(low.power).toBeLessThan(-0.05)
    expect(low.inlet).toBeGreaterThan(0)
  })

  // Split in four so that each part stays well inside the test time limit.
  test.each([
    ['with trips, first half', pwr, 0],
    ['with trips, second half', pwr, 1],
    ['without trips, first half', noTrips, 0],
    ['without trips, second half', noTrips, 1],
  ] as const)('gives no NaN at any mix of slider limits, %s', (_name, physics, half) => {
    const sliders = pwrData.controls.controls.filter((control) => control.kind === 'slider')
    const mixes = 2 ** sliders.length
    for (let mix = (half * mixes) / 2; mix < ((half + 1) * mixes) / 2; mix++) {
      const inputs: Partial<Record<EngineInputId, number>> = {}
      sliders.forEach(({ input, min, max, unit }, i) => {
        inputs[input] = toEngine((mix >> i) & 1 ? max : min, unit)
      })
      const engine = createEngine(physics)
      for (let i = 0; i < 12; i++) expectFinite(run(engine, 10, inputs))
    }
  })
})

describe('heat removed never cools the water below the heat sink', () => {
  const sinkK = pwr.thermal.sinkTemperatureK
  const flowSlider = pwrData.controls.controls.find(
    (control) => control.kind === 'slider' && control.input === 'coolantFlow',
  )
  if (flowSlider?.kind !== 'slider') throw new Error('the PWR has no flow slider')
  const flowMin = toEngine(flowSlider.min, flowSlider.unit)
  const flowMax = toEngine(flowSlider.max, flowSlider.unit)

  /** Runs and returns the lowest inlet seen at any step, and the last snapshot. */
  function lowestInlet(engine: ReactorEngine, durationS: number, inputs: EngineInputs) {
    let lowestK = Infinity
    for (let i = 0; i < Math.round(durationS / FIXED_STEP_S); i++) {
      engine.step(FIXED_STEP_S, inputs)
      if (i % 4 === 0) {
        lowestK = Math.min(lowestK, read(engine.snapshot(), 'coolantInletTemperature'))
      }
    }
    return { lowestK, now: engine.snapshot() }
  }

  test('the cap does not act at the reference point', () => {
    const now = run(createEngine(pwr), 600)
    expect(read(now, 'coolantInletTemperature')).toBeCloseTo(loop.inletTemperatureK, 9)
    expect(Math.abs(now.turbineFlowFraction - 1)).toBeLessThan(1e-9)
    expect(Math.abs(read(now, 'thermalPowerFraction') - 1)).toBeLessThan(1e-9)
  })

  test.each([0, 0.25, 0.5, 0.75, 1])(
    'flow at %d of the way from the slider minimum to maximum: steady inlet at or above the sink, heat balanced',
    (share) => {
      const flow = flowMin + share * (flowMax - flowMin)
      const { lowestK, now } = lowestInlet(createEngine(noTrips), 1500, {
        ...pwr.referenceInputs,
        coolantFlow: flow,
      })
      expect(lowestK).toBeGreaterThanOrEqual(sinkK - 1e-6)
      expect(read(now, 'coolantFlow')).toBeCloseTo(flow, 6)
      const removed = now.turbineFlowFraction / read(now, 'thermalPowerFraction')
      expect(Math.abs(removed - 1)).toBeLessThan(1e-3)
    },
  )

  test.each([
    ['the slider minimum', flowMin],
    ['pumps off', 0],
  ])('flow drop to %s: the inlet stays at or above the sink at every step', (_name, flow) => {
    for (const physics of [pwr, noTrips]) {
      const { lowestK, now } = lowestInlet(createEngine(physics), 600, {
        ...pwr.referenceInputs,
        coolantFlow: flow,
      })
      expect(lowestK).toBeGreaterThanOrEqual(sinkK - 1e-6)
      expectFinite(now)
    }
  })

  test('in a loop with no pumps, through load changes and a SCRAM', () => {
    const engine = createEngine(noPumps)
    for (const load of [0.4, 1.05, 0.2]) {
      const { lowestK } = lowestInlet(engine, 200, { ...noPumps.referenceInputs, load })
      expect(lowestK).toBeGreaterThanOrEqual(sinkK - 1e-6)
    }
    engine.scram('manual')
    const { lowestK, now } = lowestInlet(engine, 600, noPumps.referenceInputs)
    expect(lowestK).toBeGreaterThanOrEqual(sinkK - 1e-6)
    expect(read(now, 'coolantInletTemperature')).toBeCloseTo(sinkK, 3)
  })

  test('a slow flow drop through the point where the cap starts gives smooth power, with no ringing', () => {
    const engine = createEngine(noTrips)
    const powers: number[] = []
    // The pumps take 10 s to follow, so a target of 0.5 crosses the cap point (about 0.71) smoothly.
    for (let i = 0; i < 300 / FIXED_STEP_S; i++) {
      engine.step(FIXED_STEP_S, { ...pwr.referenceInputs, coolantFlow: 0.5 })
      if (i % 20 === 0) powers.push(read(engine.snapshot(), 'thermalPowerFraction'))
    }
    // Power falls the whole way: no rise means no ringing, and no step is a jump.
    for (let i = 1; i < powers.length; i++) {
      expect(powers[i]!).toBeLessThanOrEqual(powers[i - 1]! + 1e-9)
      expect(powers[i - 1]! - powers[i]!).toBeLessThan(0.01)
    }
    expect(powers.at(-1)!).toBeLessThan(0.7)
  })
})

describe('the inputs in the snapshot', () => {
  test('start at the reference inputs', () => {
    expect(createEngine(pwr).snapshot().inputs).toEqual(pwr.referenceInputs)
  })

  test('follow the targets at the input speeds', () => {
    const engine = createEngine(noTrips)
    const target = { ...pwr.referenceInputs, rodWithdrawal: 0.8, boronPpm: 790, coolantFlow: 0.9 }
    const early = run(engine, 2, target).inputs
    expect(early.rodWithdrawal).toBeCloseTo(0.7 + 2 * 0.02, 9)
    expect(early.boronPpm).toBeCloseTo(800 - 2 * 2, 9)
    // The flow target has no speed, so it changes at once. The pumps then take time to follow.
    expect(early.coolantFlow).toBe(0.9)
    expect(read(engine.snapshot(), 'coolantFlow')).toBeGreaterThan(0.9)
    const later = run(engine, 10, target).inputs
    expect(later).toEqual(target)
  })

  test('keep the last good value of a bad number and leave out unknown inputs', () => {
    const engine = createEngine(pwr)
    run(engine, 1, { ...pwr.referenceInputs, load: 0.95 })
    const now = run(engine, 1, { ...pwr.referenceInputs, load: NaN, feedwaterFlow: 0 }).inputs
    expect(now.load).toBeCloseTo(0.95, 9)
    expect(Object.keys(now).sort()).toEqual(Object.keys(pwr.referenceInputs).sort())
  })

  test('are a new object that later steps and a reset do not change', () => {
    const engine = createEngine(pwr)
    const first = run(engine, 1, { ...pwr.referenceInputs, rodWithdrawal: 0.6 })
    const copy = structuredClone(first.inputs)
    run(engine, 5, { ...pwr.referenceInputs, rodWithdrawal: 0.5, load: 0.8 })
    expect(first.inputs).toEqual(copy)
    engine.reset()
    expect(first.inputs).toEqual(copy)
    expect(engine.snapshot().inputs).toEqual(pwr.referenceInputs)
    expect(engine.snapshot().inputs).not.toBe(engine.snapshot().inputs)
  })
})

describe('period', () => {
  test('is positive when power rises and negative when it falls', () => {
    const engine = createEngine(noTrips)
    const inputs = { ...pwr.referenceInputs, rodWithdrawal: 0.9 }
    expect(read(run(engine, 5, inputs), 'period')).toBeGreaterThan(0)
    engine.scram('manual')
    expect(read(run(engine, 1), 'period')).toBeLessThan(0)
  })

  test('settles near -80 s after a SCRAM, the life of the slowest precursors', () => {
    const engine = createEngine(pwr)
    engine.scram('manual')
    const period = read(run(engine, 600), 'period')
    expect(period).toBeLessThan(-78)
    expect(period).toBeGreaterThan(-86)
  })
})

describe('input speeds', () => {
  test('rods move at their own speed, both ways, and stop at the target', () => {
    const engine = createEngine(pwr)
    const inputs = { ...pwr.referenceInputs, rodWithdrawal: 0.8 }
    expect(run(engine, 2, inputs).rodWithdrawal).toBeCloseTo(0.74, 9)
    expect(run(engine, 4, inputs).rodWithdrawal).toBe(0.8)
    expect(run(engine, 5.1).rodWithdrawal).toBe(0.7)
  })

  test('boron moves at its own speed', () => {
    const now = run(createEngine(noTrips), 10, { ...pwr.referenceInputs, boronPpm: 790 })
    expect(now.reactivityPcm.other).toBeCloseTo(80, 6)
    const early = run(createEngine(noTrips), 2, { ...pwr.referenceInputs, boronPpm: 790 })
    expect(early.reactivityPcm.other).toBeCloseTo(32, 6)
  })

  test('an input with no speed changes at once', () => {
    const engine = createEngine(sudden)
    engine.step(FIXED_STEP_S, { ...pwr.referenceInputs, rodWithdrawal: 0.2 })
    expect(engine.snapshot().rodWithdrawal).toBe(0.2)
  })

  test('a SCRAM ignores the rod speed', () => {
    const engine = createEngine(pwr)
    engine.scram('manual')
    expect(run(engine, pwr.rods.scramTimeS).rodWithdrawal).toBe(0)
  })
})

describe('a loop with no pumps', () => {
  test('holds 100% for 10 minutes', () => {
    const now = run(createEngine(noPumps), 600)
    expect(read(now, 'thermalPowerFraction')).toBeCloseTo(1, 9)
    expect(read(now, 'coolantFlow')).toBeCloseTo(1, 9)
  })

  test('flow follows the cube root of heat, and the heat balance holds', () => {
    const now = run(createEngine(noPumps), 1800, { load: 0.4 })
    const heat = read(now, 'thermalPowerFraction')
    expect(heat).toBeLessThan(0.7)
    expect(read(now, 'coolantFlow')).toBeCloseTo(Math.cbrt(heat), 9)
    const rise = read(now, 'coolantOutletTemperature') - read(now, 'coolantInletTemperature')
    expect((read(now, 'coolantFlow') * rise) / riseK / heat).toBeCloseTo(1, 4)
    expect(now.turbineFlowFraction / heat).toBeCloseTo(1, 4)
  })

  test('keeps flowing after a SCRAM', () => {
    const engine = createEngine(noPumps)
    engine.scram('manual')
    const now = run(engine, 600)
    expect(read(now, 'coolantFlow')).toBeGreaterThan(0.2)
    expectFinite(now)
  })
})

describe('bad numbers', () => {
  test.each([NaN, Infinity, -Infinity])('an input of %d keeps the last good value', (bad) => {
    const engine = createEngine(pwr)
    const good = createEngine(pwr)
    const inputs = { ...pwr.referenceInputs, rodWithdrawal: 0.6, load: 0.9 }
    run(engine, 1, inputs)
    run(good, 20, inputs)
    run(engine, 19, { ...inputs, rodWithdrawal: bad, load: bad })
    expect(engine.snapshot()).toEqual(good.snapshot())
  })

  test.each([NaN, Infinity, -1])('refuses a step of %d s', (dtS) => {
    expect(() => createEngine(pwr).step(dtS, pwr.referenceInputs)).toThrow(RangeError)
  })
})

describe('the engine contract', () => {
  test('a snapshot is a new object that later steps do not change', () => {
    const engine = createEngine(pwr)
    const first = engine.snapshot()
    const copy = structuredClone(first)
    run(engine, 5, { ...pwr.referenceInputs, rodWithdrawal: 0.6 })
    expect(first).toEqual(copy)
    expect(engine.snapshot()).not.toBe(engine.snapshot())
  })

  test('missing inputs are at the reference value, and unknown ones are ignored', () => {
    const now = run(createEngine(pwr), 60, { feedwaterFlow: 0, failedHeatPipes: 9 })
    expect(read(now, 'thermalPowerFraction')).toBeCloseTo(1, 9)
  })

  test('two engines do not share state', () => {
    const a = createEngine(pwr)
    const b = createEngine(pwr)
    a.scram('manual')
    run(a, 5)
    expect(b.snapshot()).toEqual(createEngine(pwr).snapshot())
  })

  test('an action the reactor does not have does nothing', () => {
    const engine = createEngine(pwr)
    engine.setAction('freeze-plug', true)
    expect(engine.snapshot().activeActions).toEqual([])
  })
})

describe('designs that are not supported yet', () => {
  const withThermal = (change: Partial<ReactorPhysics['thermal']>): ReactorPhysics => ({
    ...pwr,
    thermal: { ...pwr.thermal, ...change },
  })
  const boiling = { latentHeatJPerKg: 1.5e6, voidFraction: 0.4, exitQuality: 0.14 }

  test.each<[string, ReactorPhysics, RegExp]>([
    ['boiling', withThermal({ cooling: { ...loop, boiling } }), /boiling/],
    [
      'a flow control with no pumps',
      { ...noPumps, referenceInputs: { ...noPumps.referenceInputs, coolantFlow: 1 } },
      /no pumps/,
    ],
    ['liquid fuel', withThermal({ fuel: { kind: 'liquid', coreTransitTimeS: 8 } }), /liquid fuel/],
    [
      'heat pipes',
      withThermal({
        cooling: {
          kind: 'heat-pipes',
          count: 1000,
          temperatureK: 950,
          heatCapacityJPerK: 1e5,
          maxPowerPerPipeW: 1e7,
        },
      }),
      /heat pipes/,
    ],
    [
      'a separate moderator',
      withThermal({
        moderator: {
          temperatureK: 800,
          heatCapacityJPerK: 1e9,
          heatFraction: 0.05,
          cooledBy: 'coolant',
        },
      }),
      /moderator/,
    ],
    [
      'passive cooling',
      withThermal({ passiveCooling: { conductanceWPerK: 1e5, ambientTemperatureK: 300 } }),
      /passive cooling/,
    ],
    ['demonstrations', { ...pwr, actions: ['loss-of-flow'] }, /loss-of-flow/],
    ['two reactors', { ...pwr, unitCount: 2 }, /two reactors/],
    [
      'an input with no model',
      { ...pwr, referenceInputs: { ...pwr.referenceInputs, feedwaterFlow: 1 } },
      /feedwaterFlow/,
    ],
    [
      'a limit on a readout with no value',
      {
        ...pwr,
        limits: [{ id: 'void', readout: 'voidFraction', direction: 'above', amber: 0.6, red: 0.7 }],
      },
      /voidFraction/,
    ],
  ])('refuses %s with a clear error', (_name, physics, message) => {
    expect(() => createEngine(physics)).toThrow(message)
  })
})
