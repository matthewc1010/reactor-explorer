/**
 * Independent slider direction and slider end tests for steps 2.5 and 2.6 (the PWR controls, readouts
 * and warnings). Written from docs/SPEC.md sections 6 and 7, the 2.1, 2.5 and 2.6 criteria in
 * ROADMAP.md and the 2.1 PWR data (checked in 2.1), before the slider text in
 * `src/data/reactors/pwr/controls.ts` or anything in `src/ui/` was read. The slider ranges and defaults
 * are read from the controls at run time, so the tests follow whatever 2.5 sets.
 *
 * EXPECTATIONS, written first.
 *
 * Each slider moved alone from the default steady state, to a value inside the 2.1 `safeInputRanges`,
 * must settle with no trip (2.1 criterion 4 and 5), and move the outputs this way. "+" means the
 * output goes the same way as the slider, "-" the other way, "?" means the spec does not fix the sign
 * in this model, so it is measured and reported but not tested.
 *
 *   slider              power  outlet  fuel centreline  boiling margin  fuel margin  core inlet
 *   rods (withdrawal)     +       +          +                -              -           ?
 *   boron                 -       -          -                +              +           ?
 *   coolant flow          +       -          ?                +              ?           ?
 *   inlet temperature     -       ?          ?                ?              ?           +
 *   turbine load          +       ?          +                ?              -           ?
 *
 * Why:
 *   - Rods out and less boron add reactivity, so power rises until feedback stops it. More power
 *     means a hotter fuel and a bigger rise across the core. The boiling margin (boiling point minus
 *     outlet) falls as the outlet rises.
 *   - Less flow gives a bigger rise across the core at the same power (P = m cp dT), so the outlet
 *     rises. The average coolant gets hotter, and with a negative coolant coefficient the power falls
 *     a little. So power goes the same way as the flow.
 *   - A hotter inlet puts hotter water in the core: negative coolant feedback lowers power, and the
 *     core inlet readout rises with the slider.
 *     CORRECTED after the first run: I first expected the outlet to rise too (and the boiling margin
 *     to fall). That hand estimate was wrong. Worked properly with the 2.1 data: at the safe maximum
 *     power falls about 75%, the Doppler defect gives back about 2 pcm/K x 220 K = 440 pcm, so the
 *     coolant average rises only about 440 / 40 = 11 K, while half the rise across the core falls by
 *     about 0.75 x 33 / 2 = 12.4 K. Outlet = average + rise / 2, so the outlet falls a little. The sign
 *     depends on the size of the Doppler defect, so the spec does not fix it.
 *   - A lower turbine load takes less heat out, the coolant warms, and power falls through the
 *     negative coolant coefficient (2.5 criterion 5). Less power means a cooler fuel. The outlet sign
 *     depends on how far the coolant warms against the smaller rise, so it is not fixed.
 *   - Fuel margin here = the fuel temperature trip level minus the fuel centreline, so it moves
 *     against the centreline. Section 6 asks for "margin to key limits" and gives no formula, so only
 *     the direction is tested.
 *   - Electrical output follows thermal power (section 7: electrical = thermal x efficiency).
 *
 * Past the safe range, inside the slider range (2.5 criterion 2, "room to reach the warning bands"),
 * the limit on that side must warn first (amber, then red) and, if the value goes past the SCRAM level,
 * trip with that limit as the cause:
 *   - less boron, a colder inlet or more load than the safe range: the `power` limit;
 *   - less flow than the safe range: the `coolant-flow` limit (2.1 criterion 6);
 *   - a hotter inlet than the safe range: the `boiling-margin` limit.
 * Rods fully out do not reach the amber band in the 2.1 data (about 102%). The orchestrator accepted
 * this, so it is reported and not failed.
 *
 * Low coolant flow, 2.1 criterion 6 and 2.6 criteria 3 and 4: on the way down, the coolant flow
 * readout passes amber (95%), red (90%), then the SCRAM level (87%), the engine trips with cause
 * `coolant-flow`, and `reset()` gives back 100% power with no SCRAM and all warnings clear.
 *
 * Settled means: in the last two minutes of a 20 minute run, power moved under 0.2% of rated and the
 * outlet under 0.2 K (the same rule as the 2.1 tests).
 */
import { describe, expect, test } from 'vitest'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import { safeInputRanges } from '../../src/data/reactors/pwr/physics'
import type {
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  LimitId,
  LimitParams,
} from '../../src/data/types'
import { createEngine } from '../../src/physics/engine'
import { defaultsOf, nonFinite, read, run, slidersOf } from './theory'

const pwr = pwrData.physics
const sliders = slidersOf(pwrData.controls)
const defaults = defaultsOf(pwrData.controls)

const RUN_S = 1200
const TAIL_S = 120

function limit(id: LimitId): LimitParams {
  const found = pwr.limits.find((l) => l.id === id)
  if (!found) throw new Error(`the PWR has no "${id}" limit`)
  return found
}

const fuelLimit = limit('fuel-temperature')
const fuelTripK = fuelLimit.scram ?? fuelLimit.red

type Output =
  'power' | 'outlet' | 'centreline' | 'boilingMargin' | 'fuelMargin' | 'electrical' | 'inlet'

function outputs(s: EngineSnapshot): Record<Output, number> {
  const centreline = read(s, 'fuelCentrelineTemperature')
  return {
    power: read(s, 'thermalPowerFraction'),
    outlet: read(s, 'coolantOutletTemperature'),
    centreline,
    boilingMargin: read(s, 'boilingMargin'),
    fuelMargin: fuelTripK - centreline,
    electrical: read(s, 'electricalPower'),
    inlet: read(s, 'coolantInletTemperature'),
  }
}

/** The direction table from the header. 0 means "not fixed by the spec", measured only. */
const DIRECTIONS: Record<string, Record<Output, 1 | -1 | 0>> = {
  rodWithdrawal: {
    power: 1,
    outlet: 1,
    centreline: 1,
    boilingMargin: -1,
    fuelMargin: -1,
    electrical: 1,
    inlet: 0,
  },
  boronPpm: {
    power: -1,
    outlet: -1,
    centreline: -1,
    boilingMargin: 1,
    fuelMargin: 1,
    electrical: -1,
    inlet: 0,
  },
  coolantFlow: {
    power: 1,
    outlet: -1,
    centreline: 0,
    boilingMargin: 1,
    fuelMargin: 0,
    electrical: 1,
    inlet: 0,
  },
  inletTemperatureK: {
    power: -1,
    outlet: 0,
    centreline: 0,
    boilingMargin: 0,
    fuelMargin: 0,
    electrical: -1,
    inlet: 1,
  },
  load: {
    power: 1,
    outlet: 0,
    centreline: 1,
    boilingMargin: 0,
    fuelMargin: -1,
    electrical: 1,
    inlet: 0,
  },
}

/** The smallest change that counts as a move: 0.1% of power, 0.05 K, 0.1% of electrical output. */
const LEAST: Record<Output, number> = {
  power: 0.001,
  outlet: 0.05,
  centreline: 0.05,
  boilingMargin: 0.05,
  fuelMargin: 0.05,
  electrical: 0.001 * 1120e6,
  inlet: 0.05,
}

interface LimitTrace {
  amberAtS: number | null
  redAtS: number | null
  scramLevelAtS: number | null
}

function levelCrossed(l: LimitParams, value: number, level: number): boolean {
  return l.direction === 'above' ? value >= level : value <= level
}

interface Probe {
  readonly start: EngineSnapshot
  readonly before: EngineSnapshot
  readonly end: EngineSnapshot
  readonly bad: string[]
  readonly traces: Record<string, LimitTrace>
  readonly scram: EngineSnapshot['scram']
  readonly peakPower: number
}

/** Run 20 minutes with one input changed, sampling every 0.1 s. */
function probe(input: EngineInputId, value: number, seconds = RUN_S): Probe {
  const engine = createEngine(pwr)
  const start = engine.snapshot()
  const inputs: EngineInputs = { ...defaults, [input]: value }
  const bad: string[] = []
  const traces: Record<string, LimitTrace> = {}
  for (const l of pwr.limits) traces[l.id] = { amberAtS: null, redAtS: null, scramLevelAtS: null }
  let peakPower = 0
  const watch = (s: EngineSnapshot) => {
    bad.push(...nonFinite(s))
    peakPower = Math.max(peakPower, read(s, 'thermalPowerFraction'))
    for (const l of pwr.limits) {
      const v = s.readouts[l.readout]
      const t = traces[l.id]
      if (v === undefined || t === undefined) continue
      if (t.amberAtS === null && levelCrossed(l, v, l.amber)) t.amberAtS = s.timeS
      if (t.redAtS === null && levelCrossed(l, v, l.red)) t.redAtS = s.timeS
      if (l.scram !== undefined && t.scramLevelAtS === null && levelCrossed(l, v, l.scram)) {
        t.scramLevelAtS = s.timeS
      }
    }
  }
  const before = run(engine, seconds - TAIL_S, inputs, watch, 0.1)
  const end = run(engine, TAIL_S, inputs, watch, 0.1)
  return { start, before, end, bad, traces, scram: end.scram, peakPower }
}

const fmt = (n: number) => (Math.abs(n) >= 1e5 ? n.toExponential(3) : n.toFixed(4))

function describeProbe(input: EngineInputId, value: number, p: Probe): string {
  const o = outputs(p.end)
  const s = outputs(p.start)
  const parts = (Object.keys(o) as Output[]).map((k) => `${k} ${fmt(s[k])} -> ${fmt(o[k])}`)
  return `${input}=${value}: ${parts.join(', ')}; scram ${p.scram ? `${p.scram.cause} at ${p.scram.atTimeS.toFixed(2)} s` : 'none'}; peak ${fmt(p.peakPower)}`
}

const slider = (input: EngineInputId) => {
  const s = sliders.find((x) => x.input === input)
  if (!s) throw new Error(`no slider for ${input}`)
  return s
}

const safe = (input: EngineInputId) => {
  const r = (safeInputRanges as Partial<Record<EngineInputId, { min: number; max: number }>>)[input]
  if (!r) throw new Error(`no safe range for ${input}`)
  return r
}

/** Every slider that 2.5 criterion 2 names must exist, with the default at the 2.1 reference point. */
describe('2.5 criterion 2: the five PWR sliders and their defaults', () => {
  const names: EngineInputId[] = [
    'rodWithdrawal',
    'boronPpm',
    'coolantFlow',
    'inletTemperatureK',
    'load',
  ]
  test.each(names)('%s has a slider whose default is the reference input', (input) => {
    const s = slider(input)
    const ref = pwr.referenceInputs[input]
    expect(ref).toBeDefined()
    expect(Math.abs(s.default - (ref ?? NaN))).toBeLessThan(1e-6)
  })

  test.each(names)('%s: the slider covers the whole 2.1 safe range', (input) => {
    const s = slider(input)
    const r = safe(input)
    expect(s.min).toBeLessThanOrEqual(r.min + 1e-9)
    expect(s.max).toBeGreaterThanOrEqual(r.max - 1e-9)
  })
})

describe('each slider alone, inside the safe range: settles, no trip, outputs move the right way', () => {
  const cases: [EngineInputId, 'min' | 'max'][] = []
  for (const input of Object.keys(DIRECTIONS) as EngineInputId[]) {
    cases.push([input, 'min'], [input, 'max'])
  }
  test.each(cases)(
    '%s at the safe %s',
    (input, end) => {
      const value = safe(input)[end]
      const ref = pwr.referenceInputs[input] ?? NaN
      if (Math.abs(value - ref) < 1e-9) return
      const p = probe(input, value)
      const label = describeProbe(input, value, p)
      console.info(label)
      expect(p.bad, label).toEqual([])
      expect(p.scram, label).toBeNull()
      const pb = outputs(p.before)
      const pe = outputs(p.end)
      expect(Math.abs(pe.power - pb.power), `${label}: power still moving`).toBeLessThan(0.002)
      expect(Math.abs(pe.outlet - pb.outlet), `${label}: outlet still moving`).toBeLessThan(0.2)
      const sign = Math.sign(value - ref)
      const start = outputs(p.start)
      const want = DIRECTIONS[input]
      if (!want) throw new Error(input)
      for (const k of Object.keys(want) as Output[]) {
        const dir = want[k]
        if (dir === 0) continue
        expect(
          (pe[k] - start[k]) * sign * dir,
          `${label}: ${k} moved the wrong way`,
        ).toBeGreaterThan(LEAST[k])
      }
    },
    120_000,
  )
})

describe('slider ends past the safe range: the right limit warns, then trips', () => {
  /**
   * For each slider end that lies past the safe range, the limit that must act, from the header.
   * `null` means the spec does not say which limit, so the run only has to stay finite, and any trip
   * is reported.
   */
  const EXPECT: Record<string, { min: LimitId | null; max: LimitId | null }> = {
    rodWithdrawal: { min: null, max: 'power' },
    boronPpm: { min: 'power', max: null },
    coolantFlow: { min: 'coolant-flow', max: null },
    inletTemperatureK: { min: 'power', max: 'boiling-margin' },
    load: { min: null, max: 'power' },
  }
  const cases: [EngineInputId, 'min' | 'max'][] = []
  for (const input of Object.keys(EXPECT) as EngineInputId[]) {
    cases.push([input, 'min'], [input, 'max'])
  }
  test.each(cases)(
    '%s at the slider %s',
    (input, end) => {
      const s = slider(input)
      const r = safe(input)
      const value = s[end]
      const past = end === 'min' ? value < r.min - 1e-9 : value > r.max + 1e-9
      const p = probe(input, value)
      const label = describeProbe(input, value, p)
      console.info(`slider end: ${label}; traces ${JSON.stringify(p.traces)}`)
      expect(p.bad, label).toEqual([])
      if (!past) {
        // The slider stops at the safe range: it must settle with no trip.
        expect(p.scram, label).toBeNull()
        return
      }
      const want = EXPECT[input]?.[end] ?? null
      if (want === null) return
      // Accepted by the orchestrator: rods fully out stay under the amber band.
      if (input === 'rodWithdrawal') return
      const t = p.traces[want]
      if (!t) throw new Error(want)
      expect(t.amberAtS, `${label}: ${want} never reached amber`).not.toBeNull()
      if (p.scram) {
        expect(p.scram.cause, `${label}: wrong trip cause`).toBe(want)
        expect(t.redAtS, `${label}: tripped without a red warning first`).not.toBeNull()
        expect(t.amberAtS ?? Infinity).toBeLessThanOrEqual(t.redAtS ?? -Infinity)
        expect(t.redAtS ?? Infinity).toBeLessThanOrEqual(p.scram.atTimeS)
      }
    },
    120_000,
  )
})

describe('low coolant flow: amber, red, automatic SCRAM with the coolant flow cause, reset', () => {
  test('flow to the slider minimum', () => {
    const flow = slider('coolantFlow')
    const l = limit('coolant-flow')
    expect(l.scram).toBeDefined()
    // The slider must reach the trip level, otherwise the page cannot show the trip.
    expect(flow.min, 'the flow slider cannot reach the coolant flow trip level').toBeLessThan(
      l.scram ?? -Infinity,
    )
    const p = probe('coolantFlow', flow.min, 120)
    const t = p.traces['coolant-flow']
    console.info(`low flow: ${describeProbe('coolantFlow', flow.min, p)}; ${JSON.stringify(t)}`)
    expect(t?.amberAtS).not.toBeNull()
    expect(t?.redAtS).not.toBeNull()
    expect(p.scram?.cause).toBe('coolant-flow')
    expect(t?.amberAtS ?? Infinity).toBeLessThanOrEqual(t?.redAtS ?? -Infinity)
    expect(t?.redAtS ?? Infinity).toBeLessThanOrEqual(p.scram?.atTimeS ?? -Infinity)
    // Boiling margin stays above zero through the trip (2.1 criterion 6).
    expect(read(p.end, 'boilingMargin')).toBeGreaterThan(0)
  })

  test('reset after the trip gives back 100% power with nothing red or amber', () => {
    const engine = createEngine(pwr)
    const inputs: EngineInputs = { ...defaults, coolantFlow: slider('coolantFlow').min }
    run(engine, 30, inputs)
    expect(engine.snapshot().scram?.cause).toBe('coolant-flow')
    engine.reset()
    const after = run(engine, 60, defaults)
    expect(after.scram).toBeNull()
    expect(Math.abs(read(after, 'thermalPowerFraction') - 1)).toBeLessThan(0.005)
    for (const l of pwr.limits) {
      const v = read(after, l.readout)
      expect(levelCrossed(l, v, l.amber), `${l.id} still amber after reset: ${v}`).toBe(false)
    }
  })
})

describe('the engine inputs lag the sliders, so the page needs "now" marks', () => {
  test('rods drop in a SCRAM while the slider stays put', () => {
    const engine = createEngine(pwr)
    run(engine, 1, defaults)
    engine.scram('manual')
    const s = run(engine, 1, defaults)
    expect(s.rodWithdrawal).toBeLessThan((pwr.referenceInputs.rodWithdrawal ?? 1) - 0.1)
    expect(s.scram?.cause).toBe('manual')
  })

  test('boron, inlet and load move at the data rates; flow follows the pumps', () => {
    const engine = createEngine(pwr)
    const inputs: EngineInputs = {
      ...defaults,
      boronPpm: (defaults.boronPpm ?? 0) + 100,
      inletTemperatureK: (defaults.inletTemperatureK ?? 0) + 10,
      load: (defaults.load ?? 1) - 0.3,
      coolantFlow: 1.05,
    }
    const s = run(engine, 2, inputs)
    // After 2 s: boron 2 ppm/s gives +4, inlet 1 K/s gives +2, load 5%/s gives -0.1.
    expect(s.inputs.boronPpm ?? 0).toBeCloseTo((defaults.boronPpm ?? 0) + 4, 0)
    expect(s.inputs.inletTemperatureK ?? 0).toBeCloseTo((defaults.inletTemperatureK ?? 0) + 2, 0)
    expect(s.inputs.load ?? 0).toBeCloseTo((defaults.load ?? 1) - 0.1, 1)
    // The pumps lag with a 15 s time constant: after 2 s about 1 + 0.05 x (1 - e^(-2/15)) = 1.0062.
    const flow = read(s, 'coolantFlow')
    expect(flow).toBeGreaterThan(1.001)
    expect(flow).toBeLessThan(1.049)
  })
})
