/**
 * Step 2.1: the PWR physics parameters in `src/data/reactors/pwr/physics.ts`, run through the shared
 * engine. Each `describe` block below is one acceptance criterion from ROADMAP.md.
 */
import { describe, expect, test } from 'vitest'
import { physics as pwr, safeInputRanges, typicalValues } from '../data/reactors/pwr/physics'
import type {
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  ReactorEngine,
  ReadoutId,
} from '../data/types'
import { createEngine, FIXED_STEP_S } from './engine'
import { rodWorthPcm } from './reactivity'

const LONG = 120_000
const PCM = 1e-5
const reference = pwr.referenceInputs

function read(snapshot: EngineSnapshot, id: ReadoutId): number {
  const value = snapshot.readouts[id]
  if (value === undefined) throw new Error(`no readout ${id}`)
  return value
}

/**
 * Steps for `durationS` with `inputs` laid over the reference inputs. Calls `each` once a simulated
 * second, because a snapshot makes new objects.
 */
function run(
  engine: ReactorEngine,
  durationS: number,
  inputs: EngineInputs = {},
  each?: (snapshot: EngineSnapshot) => void,
): EngineSnapshot {
  const all = { ...reference, ...inputs }
  const every = Math.round(1 / FIXED_STEP_S)
  for (let i = 1; i <= Math.round(durationS / FIXED_STEP_S); i++) {
    engine.step(FIXED_STEP_S, all)
    if (each && i % every === 0) each(engine.snapshot())
  }
  return engine.snapshot()
}

function expectFinite(snapshot: EngineSnapshot) {
  for (const [id, value] of Object.entries(snapshot.readouts)) {
    if (id === 'period') expect(value).not.toBeNaN()
    else expect(Number.isFinite(value), id).toBe(true)
  }
  expect(Number.isFinite(snapshot.reactivityPcm.total)).toBe(true)
  expect(snapshot.fissionFraction).toBeGreaterThan(0)
}

/** Way-Wigner decay heat as a fraction of rated power. */
function wayWigner(timeS: number): number {
  return 0.0622 * (timeS ** -0.2 - (timeS + pwr.operatingTimeS) ** -0.2)
}

/** The stable period from the inhour equation for reactivity above zero, s. */
function stablePeriodS(reactivityPcm: number): number {
  const { beta, lambdaPerS, promptGenerationTimeS } = pwr.kinetics
  const rho = reactivityPcm * PCM
  const inhour = (w: number) =>
    beta.reduce((sum, b, i) => sum + (b * w) / (w + lambdaPerS[i]!), promptGenerationTimeS * w)
  let low = 0
  let high = rho / promptGenerationTimeS
  for (let n = 0; n < 200; n++) {
    const middle = (low + high) / 2
    if (inhour(middle) < rho) low = middle
    else high = middle
  }
  return 2 / (low + high)
}

describe('criterion 1: a generic large four-loop PWR, with every value sourced', () => {
  // The sources and "approximate" notes are comments, for the reviewers. This checks the size.
  test('about 3400 MWt', () => {
    expect(Math.abs(pwr.thermal.ratedPowerW / 3400e6 - 1)).toBeLessThan(0.05)
  })
})

describe('criterion 2: steady state at the default inputs', () => {
  test(
    'drifts under 1% in 10 minutes, heat in equals heat out, and matches the typical values',
    () => {
      const engine = createEngine(pwr)
      let worst = 0
      const end = run(engine, 600, {}, (s) => {
        worst = Math.max(worst, Math.abs(read(s, 'thermalPowerFraction') - 1))
      })
      expect(worst).toBeLessThan(0.01)
      expect(end.scram).toBeNull()
      // With no SCRAM, all heat removed goes to the turbine.
      expect(
        Math.abs(end.turbineFlowFraction / read(end, 'thermalPowerFraction') - 1),
      ).toBeLessThan(0.01)
      const pairs: [ReadoutId, number][] = [
        ['thermalPower', typicalValues.thermalPowerW],
        ['coolantInletTemperature', typicalValues.coolantInletTemperatureK],
        ['coolantOutletTemperature', typicalValues.coolantOutletTemperatureK],
        ['fuelCentrelineTemperature', typicalValues.fuelCentrelineTemperatureK],
        ['pressure', typicalValues.pressurePa],
        ['efficiency', typicalValues.efficiency],
      ]
      for (const [id, typical] of pairs) {
        expect(Math.abs(read(end, id) / typical - 1), id).toBeLessThan(0.05)
      }
    },
    LONG,
  )
})

describe('criterion 3: SCRAM from full power', () => {
  test(
    'fission under 10% in 5 s, heat under 10% in 10 s, decay heat near Way-Wigner',
    () => {
      const engine = createEngine(pwr)
      engine.scram('manual')
      expect(run(engine, 5).fissionFraction).toBeLessThan(0.1)
      const at10 = run(engine, 5)
      expect(read(at10, 'thermalPowerFraction')).toBeLessThan(0.1)
      let now = at10
      for (const timeS of [10, 100, 1000]) {
        now = run(engine, timeS - now.timeS)
        const share = read(now, 'decayHeat') / pwr.thermal.ratedPowerW
        expect(Math.abs(share / wayWigner(timeS) - 1), `${timeS} s`).toBeLessThan(0.1)
      }
    },
    LONG,
  )
})

describe('criterion 4: each input moved alone settles in the right direction', () => {
  /** Settles for 15 minutes and returns the end, the highest power and whether it tripped. */
  function settle(inputs: EngineInputs) {
    const engine = createEngine(pwr)
    let peak = 0
    const end = run(engine, 900, inputs, (s) => {
      expectFinite(s)
      peak = Math.max(peak, read(s, 'thermalPowerFraction'))
    })
    return { end, peak, power: read(end, 'thermalPowerFraction') }
  }

  test(
    'rods out raises power, and Doppler stops the rise',
    () => {
      const { end, peak, power } = settle({ rodWithdrawal: safeInputRanges.rodWithdrawal.max })
      expect(end.scram).toBeNull()
      // The rods sit nearly all the way out at full power, and fully out is still a visible rise.
      expect(reference.rodWithdrawal!).toBeGreaterThanOrEqual(0.85)
      expect(power).toBeGreaterThan(1.015)
      // The rise stops: power settles below its peak, held by the fuel and coolant feedback.
      expect(power).toBeLessThan(peak)
      expect(end.reactivityPcm.fuel).toBeLessThan(0)
      expect(Math.abs(end.reactivityPcm.total)).toBeLessThan(1)
    },
    LONG,
  )

  test.each<[string, EngineInputs]>([
    ['more boron', { boronPpm: 850 }],
    ['a hotter inlet', { inletTemperatureK: reference.inletTemperatureK! + 5 }],
    ['a lower turbine load', { load: 0.8 }],
  ])(
    '%s lowers power',
    (_name, inputs) => {
      const { end, power } = settle(inputs)
      expect(end.scram).toBeNull()
      expect(power).toBeLessThan(0.97)
      expect(power).toBeGreaterThan(0.05)
    },
    LONG,
  )

  test(
    'less flow raises the outlet temperature, and more flow lowers it',
    () => {
      const outlet = typicalValues.coolantOutletTemperatureK
      const less = settle({ coolantFlow: 0.9 })
      const more = settle({ coolantFlow: 1.05 })
      expect(less.end.scram).toBeNull()
      expect(more.end.scram).toBeNull()
      expect(read(less.end, 'coolantOutletTemperature') - outlet).toBeGreaterThan(0.1)
      expect(outlet - read(more.end, 'coolantOutletTemperature')).toBeGreaterThan(0.1)
      // Measured: +0.50 K and -0.21 K.
      expect(read(less.end, 'coolantOutletTemperature') - outlet).toBeGreaterThan(0.3)
    },
    LONG,
  )
})

describe('criterion 5: the safe input ranges', () => {
  const ids = Object.keys(safeInputRanges) as (keyof typeof safeInputRanges)[]

  test('cover every input, in order, and contain the reference point', () => {
    expect(ids.sort()).toEqual((Object.keys(reference) as EngineInputId[]).sort())
    for (const id of ids) {
      const { min, max } = safeInputRanges[id]
      expect(min, id).toBeLessThan(max)
      expect(reference[id]!, id).toBeGreaterThanOrEqual(min)
      expect(reference[id]!, id).toBeLessThanOrEqual(max)
    }
  })

  const ends = ids.flatMap((id) =>
    (['min', 'max'] as const).map((end) => [id, end, safeInputRanges[id][end]] as const),
  )

  test.each(ends)(
    '%s at its %s (%d) settles with no trip and no bad numbers',
    (id, _end, value) => {
      const engine = createEngine(pwr)
      // 30 minutes: long enough for the loop, the decay heat after a big power drop, and the boron.
      const end = run(engine, 1800, { [id]: value }, expectFinite)
      expect(end.scram).toBeNull()
      // Settled: power changes by less than 0.5% of rated in the last minute.
      const before = read(end, 'thermalPowerFraction')
      const after = read(run(engine, 60, { [id]: value }), 'thermalPowerFraction')
      expect(Math.abs(after - before)).toBeLessThan(0.005)
    },
    LONG,
  )
})

describe('criterion 6: a low coolant flow limit', () => {
  test('is on the coolant flow readout, below, with a SCRAM level', () => {
    const limit = pwr.limits.find((l) => l.id === 'coolant-flow')
    expect(limit).toMatchObject({ readout: 'coolantFlow', direction: 'below' })
    expect(limit!.scram).toBeGreaterThan(0)
  })

  test(
    'with the pumps off and no SCRAM pressed, trips within 3 s and the water never boils',
    () => {
      const engine = createEngine(pwr)
      let lowestMargin = Infinity
      for (let i = 0; i < Math.round(120 / FIXED_STEP_S); i++) {
        engine.step(FIXED_STEP_S, { ...reference, coolantFlow: 0 })
        lowestMargin = Math.min(lowestMargin, read(engine.snapshot(), 'boilingMargin'))
      }
      const { scram } = engine.snapshot()
      expect(scram?.cause).toBe('coolant-flow')
      expect(scram!.atTimeS).toBeLessThan(3)
      expect(lowestMargin).toBeGreaterThan(0)
    },
    LONG,
  )
})

describe('criterion 7: the neutron source and a restart after an hour shut down', () => {
  test('the PWR sets its own source value', () => {
    expect(pwr.kinetics.neutronSourcePerS).toBeGreaterThan(0)
  })

  test(
    'an hour at the deepest sliders, boron back with the rods in, then rods out to +300 pcm',
    () => {
      const engine = createEngine(pwr)
      // The deepest the sliders allow: every control rod in and the most boron.
      const deepest = { rodWithdrawal: 0, boronPpm: safeInputRanges.boronPpm.max }
      let lowest = 1
      run(engine, 3600, deepest, (s) => (lowest = Math.min(lowest, s.fissionFraction)))
      const shut = engine.snapshot()
      expect(shut.scram).toBeNull()
      expect(shut.fissionFraction).toBeGreaterThan(1e-10)
      expect(shut.fissionFraction).toBeLessThan(1e-6)
      expect(lowest).toBeGreaterThan(1e-10)

      // Boron back to its default first, with the rods still in, as in a real restart.
      const rodsIn = run(engine, 400, { rodWithdrawal: 0 })
      expect(rodsIn.inputs.boronPpm).toBe(reference.boronPpm)
      // The shutdown margin there, hot and shut down, must be over 1000 pcm. Measured: 1802 pcm.
      expect(rodsIn.reactivityPcm.total).toBeLessThan(-1000)

      // Rods out to the place that gives +300 pcm at the present temperatures.
      const { fuel, coolant } = rodsIn.reactivityPcm
      const rodsPcm = 300 - fuel - coolant
      const { worthPcm } = pwr.rods
      const atReference = rodWorthPcm(reference.rodWithdrawal!, worthPcm)
      let low = 0
      let high = 1
      for (let n = 0; n < 60; n++) {
        const middle = (low + high) / 2
        if (rodWorthPcm(middle, worthPcm) - atReference < rodsPcm) low = middle
        else high = middle
      }
      // Rods alone reach +300 pcm with boron at its default.
      expect(low).toBeLessThan(1)

      let timeS = 0
      const passed = new Map<number, number>()
      const reactivity: number[] = []
      const restart = { ...reference, rodWithdrawal: low }
      while (engine.snapshot().fissionFraction < 1e-2 && timeS < 1200) {
        engine.step(FIXED_STEP_S, restart)
        timeS += FIXED_STEP_S
        const s = engine.snapshot()
        for (const level of [1e-6, 1e-3, 1e-2]) {
          if (s.fissionFraction >= level && !passed.has(level)) passed.set(level, timeS)
        }
        if (passed.has(1e-6) && !passed.has(1e-3)) reactivity.push(s.reactivityPcm.total)
      }
      expect(engine.snapshot().scram).toBeNull()
      expect(passed.get(1e-2)!).toBeLessThan(600)
      const meanPcm = reactivity.reduce((sum, value) => sum + value, 0) / reactivity.length
      expect(Math.abs(meanPcm - 300)).toBeLessThan(10)
      const measuredS = (passed.get(1e-3)! - passed.get(1e-6)!) / Math.log(1e3)
      const expectedS = stablePeriodS(meanPcm)
      // The numbers for the step report.
      console.info(
        `PWR restart: shut down at ${shut.fissionFraction.toExponential(2)} of full power, ` +
          `margin ${(-rodsIn.reactivityPcm.total).toFixed(0)} pcm, rods to ${low.toFixed(3)}, ` +
          `1% after ${passed.get(1e-2)!.toFixed(1)} s, period ${measuredS.toFixed(2)} s ` +
          `against ${expectedS.toFixed(2)} s from inhour at ${meanPcm.toFixed(1)} pcm`,
      )
      expect(Math.abs(measuredS / expectedS - 1)).toBeLessThan(0.1)
    },
    LONG,
  )
})
