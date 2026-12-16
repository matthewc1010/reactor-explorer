import { describe, expect, test } from 'vitest'
import { physics as pwr } from '../data/reactors/pwr/physics'
import type { KineticsParams } from '../data/types'
import { createKinetics, type KineticsState, stepKinetics } from './kinetics'
import { FIXED_STEP_S } from './timestep'

const PCM = 1e-5
const params = pwr.kinetics
const betaTotal = params.beta.reduce((sum, beta) => sum + beta, 0)
const betaPcm = betaTotal / PCM
const GENERATION_TIMES_S = [1e-7, 1e-6, 1e-5, 1e-4, 1e-3]

function withGenerationTime(promptGenerationTimeS: number): KineticsParams {
  return { ...params, promptGenerationTimeS }
}

function run(
  state: KineticsState,
  kinetics: KineticsParams,
  reactivityPcm: (timeS: number) => number,
  durationS: number,
  stepS = FIXED_STEP_S,
): number {
  const steps = Math.round(durationS / stepS)
  for (let i = 0; i < steps; i++) stepKinetics(state, kinetics, reactivityPcm(i * stepS), stepS)
  return state.power
}

/** The inhour equation: the reactivity (dk/k) that makes power change as exp(rate x t). */
function inhour(kinetics: KineticsParams, rate: number): number {
  return kinetics.beta.reduce(
    (sum, beta, i) => sum + (beta * rate) / (rate + kinetics.lambdaPerS[i]!),
    kinetics.promptGenerationTimeS * rate,
  )
}

/** All seven rates, 1/s, largest first. The inhour equation rises between its poles at -lambda. */
function inhourRates(kinetics: KineticsParams, rho: number): number[] {
  const generation = kinetics.promptGenerationTimeS
  const far = (Math.abs(rho) + 1) / generation
  const edges = [far, ...kinetics.lambdaPerS.map((lambda) => -lambda), -far]
  return edges.slice(0, -1).map((top, i) => {
    let high = top
    let low = edges[i + 1]!
    for (let n = 0; n < 200; n++) {
      const middle = (low + high) / 2
      if (inhour(kinetics, middle) < rho) low = middle
      else high = middle
    }
    return (low + high) / 2
  })
}

/** Exact power after a step change in reactivity from equilibrium at power 1. */
function exactPower(kinetics: KineticsParams, reactivityPcm: number, timeS: number): number {
  const rho = reactivityPcm * PCM
  return inhourRates(kinetics, rho).reduce((power, rate) => {
    const slope = kinetics.beta.reduce((sum, beta, i) => {
      const lambda = kinetics.lambdaPerS[i]!
      return sum + (beta * lambda) / (rate + lambda) ** 2
    }, kinetics.promptGenerationTimeS)
    return power + (rho / (rate * slope)) * Math.exp(rate * timeS)
  }, 0)
}

function expectHealthy(state: KineticsState) {
  for (const value of [state.power, ...state.precursors]) {
    expect(Number.isFinite(value)).toBe(true)
    expect(value).toBeGreaterThan(0)
  }
}

describe('steady state', () => {
  test('starts at power 1 with six precursor groups in equilibrium', () => {
    const state = createKinetics(params)
    expect(state.power).toBe(1)
    expect(state.precursors).toHaveLength(6)
    state.precursors.forEach((amount, i) => {
      const made = params.beta[i]! / params.promptGenerationTimeS
      expect((params.lambdaPerS[i]! * amount) / made).toBeCloseTo(1, 12)
    })
  })

  test.each([2e-5, ...GENERATION_TIMES_S])(
    'drifts less than 0.0001%% in 10 minutes with a generation time of %d s',
    (generationTimeS) => {
      const kinetics = withGenerationTime(generationTimeS)
      const power = run(createKinetics(kinetics), kinetics, () => 0, 600)
      expect(Math.abs(power - 1)).toBeLessThan(1e-6)
    },
  )

  test('a step of zero seconds changes nothing', () => {
    const state = createKinetics(params)
    const before = structuredClone(state)
    stepKinetics(state, params, 100, 0)
    expect(state).toEqual(before)
  })
})

test.each([NaN, Infinity, -Infinity])('refuses a reactivity of %d', (reactivityPcm) => {
  const state = createKinetics(params)
  const before = structuredClone(state)
  expect(() => stepKinetics(state, params, reactivityPcm, FIXED_STEP_S)).toThrow(RangeError)
  expect(state).toEqual(before)
})

describe('a step of +100 pcm', () => {
  const jump = betaPcm / (betaPcm - 100)

  test('gives the prompt jump', () => {
    // Long after the prompt part settles (4 ms), and before the delayed neutrons build up.
    const power = run(createKinetics(params), params, () => 100, 0.1)
    expect(Math.abs(power / jump - 1)).toBeLessThan(0.02)
  })

  test('gives the long-term period from the inhour equation', () => {
    const state = createKinetics(params)
    const early = run(state, params, () => 100, 300)
    const late = run(state, params, () => 100, 60)
    const period = 60 / Math.log(late / early)
    const expected = 1 / inhourRates(params, 100 * PCM)[0]!
    expect(Math.abs(period / expected - 1)).toBeLessThan(0.02)
  })
})

describe('against the exact solution for a step change', () => {
  const steps = [-5000, -100, 100, 400, betaPcm, 1.5 * betaPcm]
  const cases = [2e-5, ...GENERATION_TIMES_S].flatMap((generationTimeS) =>
    steps.map((reactivityPcm) => [generationTimeS, reactivityPcm] as const),
  )

  test.each(cases)('generation time %d s, %d pcm', (generationTimeS, reactivityPcm) => {
    const kinetics = withGenerationTime(generationTimeS)
    const state = createKinetics(kinetics)
    let timeS = 0
    for (const checkS of [0.02, 0.1, 1, 10]) {
      const exact = exactPower(kinetics, reactivityPcm, checkS)
      // Past this size, a tiny error in the growth rate gives a large one in the power.
      if (exact > 1e6) break
      run(state, kinetics, () => reactivityPcm, checkS - timeS)
      timeS = checkS
      expect(Math.abs(state.power / exact - 1)).toBeLessThan(0.005)
    }
  })
})

describe('stability at the fixed timestep', () => {
  test.each(GENERATION_TIMES_S)(
    'a generation time of %d s survives a rough ride',
    (generationTimeS) => {
      const kinetics = withGenerationTime(generationTimeS)
      const state = createKinetics(kinetics)
      const ride = [100, -5000, 300, -20000, 0, 500, -300]
      let previous = state.power
      ride.forEach((reactivityPcm) => {
        run(state, kinetics, () => reactivityPcm, 5)
        expectHealthy(state)
        previous = state.power
      })
      // Power settles smoothly, without the ringing of an unstable or badly damped method.
      for (let i = 0; i < 2000; i++) {
        stepKinetics(state, kinetics, -300, FIXED_STEP_S)
        expect(state.power).toBeLessThan(previous)
        previous = state.power
      }
    },
  )

  test('a long shutdown never reaches zero', () => {
    const state = createKinetics(params)
    run(state, params, () => -5000, 200_000, 1)
    expectHealthy(state)
  })
})

describe('above prompt critical', () => {
  const cases = GENERATION_TIMES_S.flatMap((generationTimeS) =>
    [1, 1.0001, 1.1, 2, 10].map((dollars) => [generationTimeS, dollars] as const),
  )

  test.each(cases)(
    'generation time %d s, %d x beta: finite, positive and rising',
    (generationTimeS, dollars) => {
      const kinetics = withGenerationTime(generationTimeS)
      const state = createKinetics(kinetics)
      let previous = state.power
      // Stop before the power ceiling, where the rise ends by design.
      for (let i = 0; i < 200 && previous < 1e190; i++) {
        stepKinetics(state, kinetics, dollars * betaPcm, FIXED_STEP_S)
        expectHealthy(state)
        expect(state.power).toBeGreaterThan(previous)
        previous = state.power
      }
    },
  )

  test('a runaway with no feedback stops at a finite ceiling, and a SCRAM still works', () => {
    const kinetics = withGenerationTime(1e-7)
    const state = createKinetics(kinetics)
    run(state, kinetics, () => 10 * betaPcm, 60)
    expectHealthy(state)
    const peak = state.power
    run(state, kinetics, () => -5000, 1)
    expectHealthy(state)
    expect(state.power).toBeLessThan(peak * 0.2)
  })
})

describe('halving the timestep', () => {
  // Withdraw rods to +100 pcm over 5 s, hold for 25 s, then insert 5000 pcm over 2.5 s.
  const ramps = (timeS: number) =>
    timeS < 30
      ? 100 * Math.min(1, timeS / 5)
      : Math.max(-5000, 100 - 5100 * Math.min(1, (timeS - 30) / 2.5))
  const jumps = (timeS: number) => (timeS < 30 ? 100 : -5000)

  test.each([
    ['ramps', ramps],
    ['jumps', jumps],
  ])('changes a transient made of %s by less than 1%%', (_name, reactivity) => {
    const whole = createKinetics(params)
    const half = createKinetics(params)
    let worst = 0
    for (let i = 0; i < Math.round(60 / FIXED_STEP_S); i++) {
      const shifted = (timeS: number) => reactivity(i * FIXED_STEP_S + timeS)
      const a = run(whole, params, shifted, FIXED_STEP_S)
      const b = run(half, params, shifted, FIXED_STEP_S, FIXED_STEP_S / 2)
      worst = Math.max(worst, Math.abs(b / a - 1))
    }
    expect(worst).toBeLessThan(0.01)
  })
})
