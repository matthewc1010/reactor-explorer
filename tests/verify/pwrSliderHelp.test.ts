/**
 * Step 2.5: the numbers in the PWR slider help text must be true in the engine. Each test quotes the
 * claim from `src/data/reactors/pwr/controls.ts` (the user-facing `help` strings, first at 6e126ef,
 * then the fix round 3 text at 742b85e) and measures it with the public engine API, each input moved
 * alone from the default steady state.
 *
 * Slider values are set in display units as the page sets them, then turned into engine units with
 * `toEngine`, so the test checks what a user who drags the slider to that mark would see.
 *
 * Tolerances for "about": a stated percentage of power must be within 2 points of the measured value
 * (for example "about 61%" passes from 59% to 63%). A stated trip setting must be where the trip
 * really starts on the slider's own steps (the slider value named trips, the next step on the safe side
 * does not), or within one slider step of it when the text says "about".
 */
import { describe, expect, test } from 'vitest'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import type { EngineInputId, EngineInputs, EngineSnapshot } from '../../src/data/types'
import { toEngine } from '../../src/data/units'
import { createEngine } from '../../src/physics/engine'
import { defaultsOf, read, run } from './theory'

const pwr = pwrData.physics
const defaults = defaultsOf(pwrData.controls)

function sliderDef(input: EngineInputId) {
  const c = pwrData.controls.controls.find((x) => x.kind === 'slider' && x.input === input)
  if (!c || c.kind !== 'slider') throw new Error(`no slider for ${input}`)
  return c
}

interface Result {
  readonly end: EngineSnapshot
  readonly trippedAtS: number | null
  readonly cause: string | null
  readonly peakPower: number
}

/** Move one slider to a display value and run. */
function settle(input: EngineInputId, display: number, seconds = 1200): Result {
  const def = sliderDef(input)
  const engine = createEngine(pwr)
  const inputs: EngineInputs = { ...defaults, [input]: toEngine(display, def.unit) }
  let peakPower = 0
  const end = run(
    engine,
    seconds,
    inputs,
    (s) => {
      peakPower = Math.max(peakPower, read(s, 'thermalPowerFraction'))
    },
    0.05,
  )
  return {
    end,
    trippedAtS: end.scram?.atTimeS ?? null,
    cause: end.scram?.cause ?? null,
    peakPower,
  }
}

const power = (r: Result) => read(r.end, 'thermalPowerFraction')

describe('rods help text', () => {
  test('"pulling them fully out raises power by only about 2%"', () => {
    const r = settle('rodWithdrawal', 100)
    console.info(`rods 100%: power ${power(r)}`)
    expect(r.cause).toBeNull()
    expect(Math.abs(power(r) - 1.02)).toBeLessThan(0.02)
  })

  test('"all the way in to shut the reactor down"', () => {
    const r = settle('rodWithdrawal', 0)
    console.info(`rods 0%: fission ${r.end.fissionFraction}, power ${power(r)}`)
    expect(r.end.fissionFraction).toBeLessThan(0.001)
  })
})

describe('boron help text', () => {
  // Fix round 3 (742b85e) text: "Less raises it, and 15 ppm below the normal setting is enough to
  // trip the reactor". No "about", so exact on the slider's steps: 15 ppm below trips, 10 does not.
  test('"15 ppm below the normal setting is enough to trip the reactor"', () => {
    const step = sliderDef('boronPpm').step
    const normal = sliderDef('boronPpm').default
    // Find the first slider step below the default that trips.
    let firstTrip: number | null = null
    const seen: string[] = []
    for (let ppm = normal - step; ppm >= sliderDef('boronPpm').min; ppm -= step) {
      const r = settle('boronPpm', ppm)
      seen.push(
        `${ppm} ppm: settles ${power(r).toFixed(4)}, peak ${r.peakPower.toFixed(4)}, trip ${r.cause}`,
      )
      if (r.cause) {
        firstTrip = ppm
        break
      }
    }
    console.info(`boron below default:\n${seen.join('\n')}`)
    expect(firstTrip).toBe(normal - 15)
  })

  /**
   * Fix round 3 text: "Here boron changes by 2 ppm each second, so a big change takes a few minutes."
   * The first round's "mixes in seconds" was false (250 s to the top) and was marked `test.fails`;
   * the mark is removed now that the claim changed. Measured in the engine, not read from the data:
   * the rate after 10 s must be 2 ppm/s within 1%, and the biggest move on the slider (default to the
   * top, and the whole span) must take "a few minutes", which I read as 2 to 6 minutes.
   */
  test('"boron changes by 2 ppm each second, so a big change takes a few minutes"', () => {
    const def = sliderDef('boronPpm')
    const engine = createEngine(pwr)
    const s = run(engine, 10, { ...defaults, boronPpm: def.max })
    const rate = ((s.inputs.boronPpm ?? 0) - def.default) / 10
    const toMax = (def.max - def.default) / rate
    const span = (def.max - def.min) / rate
    console.info(`boron rate ${rate} ppm/s: default to max ${toMax} s, whole span ${span} s`)
    expect(Math.abs(rate - 2)).toBeLessThan(0.02)
    for (const t of [toMax, span]) {
      expect(t).toBeGreaterThanOrEqual(120)
      expect(t).toBeLessThanOrEqual(360)
    }
  })
})

describe('coolant flow help text', () => {
  test('"Less flow lets the water get hotter, which lowers power a little"', () => {
    const r = settle('coolantFlow', 92)
    console.info(`flow 92%: power ${power(r)}, outlet ${read(r.end, 'coolantOutletTemperature')}`)
    expect(r.cause).toBeNull()
    expect(power(r)).toBeLessThan(1)
    expect(power(r)).toBeGreaterThan(0.9)
    expect(read(r.end, 'coolantOutletTemperature')).toBeGreaterThan(
      read(createEngine(pwr).snapshot(), 'coolantOutletTemperature'),
    )
  })

  // Fix round 3: the text is built from the limit, "Below 95% a warning shows, and below 87% the
  // reactor trips". No "about" now, so exact: 87% must not trip, 86% must.
  test('"Below 95% a warning shows, and below 87% the reactor trips"', () => {
    const flow = pwr.limits.find((l) => l.id === 'coolant-flow')
    expect(flow?.amber).toBeCloseTo(0.95, 6)
    const rows: string[] = []
    const results = new Map<number, Result>()
    for (const pct of [96, 95, 94, 91, 90, 89, 88, 87, 86, 85]) {
      const r = settle('coolantFlow', pct, 300)
      results.set(pct, r)
      rows.push(`${pct}%: core flow ${read(r.end, 'coolantFlow').toFixed(4)}, trip ${r.cause}`)
    }
    console.info(`flow steps:\n${rows.join('\n')}`)
    // 94% must settle below the amber line (a warning shows), 96% above it.
    expect(read(results.get(94)!.end, 'coolantFlow')).toBeLessThan(0.95)
    expect(read(results.get(96)!.end, 'coolantFlow')).toBeGreaterThan(0.95)
    expect(results.get(88)!.cause).toBeNull()
    expect(results.get(87)!.cause).toBeNull()
    expect(results.get(86)!.cause).toBe('coolant-flow')
  })

  test('"With the pumps off, natural circulation still moves some water"', () => {
    const r = settle('coolantFlow', 0, 600)
    const flow = read(r.end, 'coolantFlow')
    console.info(`pumps off, 10 min: core flow ${flow}, power ${power(r)}`)
    expect(flow).toBeGreaterThan(0)
  })

  /**
   * "The pumps take several seconds to change speed." Re-check (r2), asked by the orchestrator after a
   * fact-checker note. My first version only asked that flow be halfway from 100% to 90% within 2 to
   * 30 s, which was too loose to test "several seconds". My reading now, set before measuring the
   * coastdown: "several seconds" in plain English is about 3 to 9 s, so a change of pump speed must be
   * at least 90% done within 10 s, both for a 10% cut and for pumps off. The pumps-off coastdown is
   * logged at 5, 10, 25 and 40 s for the report.
   *
   * KNOWN FALSE at 742b85e, marked `test.fails` (reviews/2.5-2.6-r2-physics-verifier.md, minor). When
   * the text says "tens of seconds" or similar, change this test to that claim and remove the mark.
   */
  test.fails(
    '"The pumps take several seconds to change speed": 90% of a change within 10 s',
    () => {
      const timeTo90 = (target: number) => {
        const engine = createEngine(pwr)
        const samples: string[] = []
        const trace: [number, number][] = []
        const end = run(
          engine,
          120,
          { ...defaults, coolantFlow: target },
          (s) => trace.push([s.timeS, read(s, 'coolantFlow')]),
          0.05,
        )
        const finalFlow = read(end, 'coolantFlow')
        const line = 1 - 0.9 * (1 - finalFlow)
        const hit = trace.find(([, f]) => f <= line)?.[0] ?? null
        for (const t of [5, 10, 25, 40, 60]) {
          const f = trace.find(([time]) => time >= t - 1e-9)?.[1]
          samples.push(`${t} s: ${((f ?? NaN) * 100).toFixed(1)}%`)
        }
        console.info(
          `flow slider ${target * 100}%: settles at ${(finalFlow * 100).toFixed(1)}%, 90% of the change after ${hit} s; ${samples.join(', ')}`,
        )
        return hit
      }
      const cut = timeTo90(0.9)
      const off = timeTo90(0)
      expect(cut ?? Infinity).toBeLessThanOrEqual(10)
      expect(off ?? Infinity).toBeLessThanOrEqual(10)
    },
  )
})

describe('inlet temperature help text', () => {
  /**
   * Fix round 3 text: "within about half a degree near the normal setting, and about 7 °C below it at
   * the warm end". My reading, set before measuring the new text: "near" is within 3 °C of the 292 °C
   * normal (289 to 295 °C); "about half a degree" is at most 0.75 °C; "about 7 °C below" at the top
   * of the slider is a reading 6 to 8 °C under the slider.
   */
  test('"within about half a degree near the normal setting, and about 7 °C below it at the warm end"', () => {
    const rows: string[] = []
    const gap = (c: number) => {
      const r = settle('inletTemperatureK', c)
      const shown = read(r.end, 'coolantInletTemperature') - 273.15
      rows.push(`${c} °C: inlet reads ${shown.toFixed(2)} °C, power ${power(r).toFixed(4)}`)
      return shown - c
    }
    const normal = sliderDef('inletTemperatureK').default
    const near = [-3, -2, -1, 1, 2, 3].map((d) => gap(normal + d))
    const warm = gap(sliderDef('inletTemperatureK').max)
    console.info(`inlet:\n${rows.join('\n')}`)
    for (const g of near) expect(Math.abs(g)).toBeLessThanOrEqual(0.75)
    expect(warm).toBeLessThanOrEqual(-6)
    expect(warm).toBeGreaterThanOrEqual(-8)
  })

  test('"at 288 °C or colder the reactor trips"', () => {
    const r289 = settle('inletTemperatureK', 289)
    const r288 = settle('inletTemperatureK', 288)
    console.info(
      `inlet 289: ${power(r289)} trip ${r289.cause} peak ${r289.peakPower}; 288: trip ${r288.cause} at ${r288.trippedAtS}`,
    )
    expect(r289.cause).toBeNull()
    expect(r288.cause).toBe('power')
  })
})

describe('turbine heat demand help text', () => {
  test('"50% settles at about 61% power, and 20% at about 28%"', () => {
    const r50 = settle('load', 50)
    const r20 = settle('load', 20)
    console.info(`load 50%: ${power(r50)}, 20%: ${power(r20)}`)
    expect(r50.cause).toBeNull()
    expect(r20.cause).toBeNull()
    expect(Math.abs(power(r50) - 0.61)).toBeLessThan(0.02)
    expect(Math.abs(power(r20) - 0.28)).toBeLessThan(0.02)
  })

  test('"at about 115% or more power trips the reactor"', () => {
    const rows: string[] = []
    const res = new Map<number, Result>()
    for (const pct of [112, 113, 114, 115, 116]) {
      const r = settle('load', pct)
      res.set(pct, r)
      rows.push(
        `${pct}%: settles ${power(r).toFixed(4)}, peak ${r.peakPower.toFixed(4)}, trip ${r.cause} at ${r.trippedAtS}`,
      )
    }
    console.info(`load steps:\n${rows.join('\n')}`)
    // "about": the first tripping step is within one step of 115%.
    expect(res.get(115)!.cause).toBe('power')
    expect(res.get(113)!.cause).toBeNull()
  })
})
