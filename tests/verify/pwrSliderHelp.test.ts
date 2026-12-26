/**
 * Step 2.5: the numbers in the PWR slider help text must be true in the engine. Each test quotes the
 * claim from `src/data/reactors/pwr/controls.ts` (the user-facing `help` strings at the 6e126ef commit)
 * and measures it with the public engine API, each input moved alone from the default steady state.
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
  test('"only about 10 ppm below the normal setting power reaches its trip level"', () => {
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
    expect(firstTrip).not.toBeNull()
    // "about 10 ppm": within one slider step of 10 ppm below the default.
    expect(Math.abs(normal - (firstTrip ?? 0) - 10)).toBeLessThanOrEqual(step)
  })

  /**
   * KNOWN FALSE, marked `test.fails` so the suite stays green while the issue is open (reviews/
   * 2.5-2.6-physics-verifier.md, minor issue; first raised in reviews/2.5b-code-reviewer.md). At
   * 2 ppm/s, the default to the top of the slider takes 250 s, about 4 minutes. When the help text or
   * the rate is fixed, this test will report "expected to fail" and the mark must be removed.
   */
  test.fails(
    '"Here boron mixes in seconds": time to move the boron from the default to each end',
    () => {
      const rate = pwr.inputRatesPerS?.boronPpm ?? Infinity
      const def = sliderDef('boronPpm')
      const toMax = (def.max - def.default) / rate
      const toMin = (def.default - def.min) / rate
      console.info(`boron at ${rate} ppm/s: to max ${toMax} s, to min ${toMin} s`)
      // Seconds, read plainly, is under a minute.
      expect(toMax, `default to the top of the slider takes ${toMax} s`).toBeLessThan(60)
    },
  )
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

  test('"Below 95% a warning shows, and below about 87% the reactor trips"', () => {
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
    // "below about 87%": 88% must not trip, and 86% must.
    expect(results.get(88)!.cause).toBeNull()
    expect(results.get(86)!.cause).toBe('coolant-flow')
  })

  test('"With the pumps off, natural circulation still moves some water"', () => {
    const r = settle('coolantFlow', 0, 600)
    const flow = read(r.end, 'coolantFlow')
    console.info(`pumps off, 10 min: core flow ${flow}, power ${power(r)}`)
    expect(flow).toBeGreaterThan(0)
  })

  test('"The pumps take several seconds to change speed": flow 100% -> 90%', () => {
    const engine = createEngine(pwr)
    const inputs: EngineInputs = { ...defaults, coolantFlow: 0.9 }
    const half = { at: null as number | null }
    run(
      engine,
      60,
      inputs,
      (s) => {
        if (half.at === null && read(s, 'coolantFlow') <= 0.95) half.at = s.timeS
      },
      0.05,
    )
    console.info(`flow halfway from 100% to 90% after ${half.at} s`)
    expect(half.at).not.toBeNull()
    expect(half.at ?? 0).toBeGreaterThan(2)
    expect(half.at ?? Infinity).toBeLessThan(30)
  })
})

describe('inlet temperature help text', () => {
  test('"from a fraction of a degree near the normal setting to several degrees at the warm end"', () => {
    const rows: string[] = []
    const gap = (c: number) => {
      const r = settle('inletTemperatureK', c)
      const shown = read(r.end, 'coolantInletTemperature') - 273.15
      rows.push(`${c} °C: inlet reads ${shown.toFixed(2)} °C, power ${power(r).toFixed(4)}`)
      return Math.abs(shown - c)
    }
    const near = [291, 293, 295].map(gap)
    const warm = gap(sliderDef('inletTemperatureK').max)
    console.info(`inlet:\n${rows.join('\n')}`)
    for (const g of near) expect(g).toBeLessThan(1)
    expect(warm).toBeGreaterThanOrEqual(2)
    expect(warm).toBeLessThan(10)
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
