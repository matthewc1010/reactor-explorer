/**
 * Independent tests for step 1.4, written from docs/SPEC.md section 7 and the criteria in ROADMAP.md
 * before the implementation was read. The reference is the exact solution below, not other code.
 *
 * Exact solution of the point kinetics equations for a constant reactivity.
 * With L = prompt generation time, b = total beta and q_i = L x (precursors of group i):
 *   L dn/dt = (rho - b) n + sum(lambda_i q_i)
 *   dq_i/dt = beta_i n - lambda_i q_i
 * The Laplace transform gives N(s) = [L n0 + sum(lambda_i q_i0 / (s + lambda_i))] / D(s), where
 *   D(s) = s (L + sum(beta_i / (s + lambda_i))) - rho
 * D(s) = 0 is the inhour equation. It has seven real roots, one on each side of every -lambda_i:
 * D rises from minus infinity to plus infinity in each gap. So n(t) is a sum of seven exponentials,
 * and the size of each one is the numerator over D'(s) at its root.
 * Checked against a fourth order Runge-Kutta solution with 10 microsecond steps: they agree to
 * 10 figures for +100, -100, -5000, +300 and +750 pcm.
 */
import { describe, expect, test } from 'vitest'
import type { KineticsParams } from '../../src/data/types'
import { createKinetics, stepKinetics } from '../../src/physics/kinetics'
import { FIXED_STEP_S } from '../../src/physics/timestep'

interface ExactState {
  readonly n: number
  readonly q: readonly number[]
}

const PCM = 1e-5

const totalBeta = (params: KineticsParams): number =>
  params.beta.reduce((sum, beta) => sum + beta, 0)

/** Power 1 with every precursor group in balance. */
const equilibrium = (params: KineticsParams): ExactState => ({
  n: 1,
  q: params.beta.map((beta, i) => beta / params.lambdaPerS[i]!),
})

/** The seven roots of the inhour equation, 1/s, largest first. */
function inhourRoots(params: KineticsParams, rhoPcm: number): number[] {
  const { beta, lambdaPerS, promptGenerationTimeS: life } = params
  const rho = rhoPcm * PCM
  const d = (s: number) =>
    s * (life + beta.reduce((sum, b, i) => sum + b / (s + lambdaPerS[i]!), 0)) - rho
  const far = (totalBeta(params) + Math.abs(rho)) / life + 10
  const poles = lambdaPerS.map((lambda) => -lambda)
  const edges = [far, ...poles, -far]
  return edges.slice(1).map((edge, i) => {
    let low = edge
    let high = edges[i]!
    for (let k = 0; k < 200; k++) {
      const middle = (low + high) / 2
      if (d(middle) > 0) high = middle
      else low = middle
    }
    return (low + high) / 2
  })
}

/** The state after `tS` seconds at a constant reactivity. */
function exactAfter(
  params: KineticsParams,
  start: ExactState,
  rhoPcm: number,
  tS: number,
): ExactState {
  const { beta, lambdaPerS, promptGenerationTimeS: life } = params
  const modes = inhourRoots(params, rhoPcm).map((s) => {
    const top =
      life * start.n +
      start.q.reduce((sum, q, i) => sum + (lambdaPerS[i]! * q) / (s + lambdaPerS[i]!), 0)
    const slope =
      life + beta.reduce((sum, b, i) => sum + (b * lambdaPerS[i]!) / (s + lambdaPerS[i]!) ** 2, 0)
    return { s, size: top / slope }
  })
  return {
    n: modes.reduce((sum, { s, size }) => sum + size * Math.exp(s * tS), 0),
    q: start.q.map((q, i) => {
      const lambda = lambdaPerS[i]!
      const decay = Math.exp(-lambda * tS)
      return modes.reduce(
        (sum, { s, size }) => sum + (beta[i]! * size * (Math.exp(s * tS) - decay)) / (s + lambda),
        q * decay,
      )
    }),
  }
}

/** U-235, thermal fission (Keepin). Total beta is 0.006502. Same values as the stub PWR. */
const U235: KineticsParams = {
  beta: [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
  lambdaPerS: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01],
  promptGenerationTimeS: 2e-5,
}
const withLife = (promptGenerationTimeS: number): KineticsParams => ({
  ...U235,
  promptGenerationTimeS,
})
/** A fast reactor on plutonium: total beta about a third of U-235, and a very short life. */
const FAST: KineticsParams = {
  beta: [0.0000798, 0.000588, 0.000454, 0.000689, 0.000217, 0.0000735],
  lambdaPerS: [0.0129, 0.0311, 0.134, 0.331, 1.26, 3.21],
  promptGenerationTimeS: 4e-7,
}

/**
 * The fixed timestep of the engine is set in step 1.6, so these cover the sensible range. At 60
 * frames a second and 60x speed, one frame is one second of simulated time.
 */
const STEPS_S = [0.01, 0.02, 0.05, 0.1]
const LIVES_S = [1e-7, 1e-6, 1e-5, 1e-4, 1e-3]

/** Reactivity in pcm, then how long to hold it in seconds. */
type Segment = readonly [rhoPcm: number, forS: number]

/** Power at the end of the segments. Calls `watch` after every step. */
function run(
  params: KineticsParams,
  dtS: number,
  segments: readonly Segment[],
  watch?: (power: number) => void,
): number {
  const state = createKinetics(params)
  for (const [rho, forS] of segments) {
    for (let i = Math.round(forS / dtS); i > 0; i--) {
      stepKinetics(state, params, rho, dtS)
      watch?.(state.power)
    }
  }
  return state.power
}

const exact = (params: KineticsParams, segments: readonly Segment[]): number =>
  segments.reduce((state, [rho, forS]) => exactAfter(params, state, rho, forS), equilibrium(params))
    .n

const relativeError = (value: number, expected: number) => Math.abs(value / expected - 1)

describe('the reference solution', () => {
  test('gives the textbook prompt jump and period', () => {
    // beta / (beta - rho) = 0.006502 / 0.005502 = 1.1818. At 0.1 s the delayed neutrons have added
    // sum(lambda beta) x (n - 1) / (beta - rho) x t = 0.002635 x 0.1818 / 0.005502 x 0.1 = 0.0087.
    expect(exact(U235, [[100, 0.1]])).toBeCloseTo(1.1895, 4)
    // Inhour equation at +100 pcm. By hand, the one-group estimate (b - rho) / (lambda rho) with
    // lambda = b / sum(beta / lambda) = 0.0767 1/s is 72 s. Six groups give 54.9 s.
    expect(1 / inhourRoots(U235, 100)[0]!).toBeCloseTo(54.92, 2)
    // Far below critical the longest-lived group rules: 1 / 0.0124 = 80.6 s.
    expect(-1 / inhourRoots(U235, -100000)[0]!).toBeCloseTo(80.66, 2)
  })
})

describe('createKinetics', () => {
  test('starts at power 1 with six precursor groups', () => {
    const state = createKinetics(U235)
    expect(state.power).toBe(1)
    expect(state.precursors).toHaveLength(6)
    for (const c of state.precursors) expect(Number.isFinite(c) && c > 0).toBe(true)
  })

  test('gives each caller its own state', () => {
    const a = createKinetics(U235)
    const b = createKinetics(U235)
    const before = structuredClone(b)
    for (let i = 0; i < 50; i++) stepKinetics(a, U235, 200, 0.02)
    expect(a.power).toBeGreaterThan(1.1)
    expect(b).toEqual(before)
  })
})

describe('stepKinetics at zero reactivity', () => {
  const cases = [...LIVES_S.map(withLife), FAST].flatMap((params) =>
    STEPS_S.map((dtS) => ({ params, dtS, life: params.promptGenerationTimeS })),
  )
  test.each(cases)('holds power for 10 minutes (life $life s, step $dtS s)', ({ params, dtS }) => {
    let worst = 0
    run(params, dtS, [[0, 600]], (power) => (worst = Math.max(worst, Math.abs(power - 1))))
    expect(worst).toBeLessThan(1e-6) // 0.0001%
  })
})

describe('stepKinetics after a step in reactivity', () => {
  test.each(STEPS_S)('+100 pcm gives the prompt jump within 2%% (step %d s)', (dtS) => {
    // The prompt part has a time constant of 2e-5 / 0.005502 = 3.6 ms, so it is over by 0.1 s.
    const jump = totalBeta(U235) / (totalBeta(U235) - 100 * PCM)
    expect(relativeError(run(U235, dtS, [[100, 0.1]]), jump)).toBeLessThan(0.02)
  })

  test.each([-100, -1000, -5000])('%d pcm gives the prompt drop within 2%%', (rho) => {
    const drop = exact(U235, [[rho, 0.1]])
    expect(relativeError(run(U235, 0.01, [[rho, 0.1]]), drop)).toBeLessThan(0.02)
  })

  test.each([
    // [pcm, start, end, period from the inhour equation]
    [50, 400, 600, 136.87],
    [100, 300, 400, 54.92],
    [300, 60, 80, 7.079],
    [-100, 900, 1200, -129.98],
    [-5000, 600, 900, -81.0],
  ])('%d pcm settles to the inhour period within 2%%', (rho, startS, endS, period) => {
    expect(relativeError(1 / inhourRoots(U235, rho)[0]!, period)).toBeLessThan(0.001)
    const state = createKinetics(U235)
    const dtS = 0.02
    const advance = (forS: number) => {
      for (let i = Math.round(forS / dtS); i > 0; i--) stepKinetics(state, U235, rho, dtS)
      return state.power
    }
    const first = advance(startS)
    const last = advance(endS - startS)
    expect(relativeError((endS - startS) / Math.log(last / first), period)).toBeLessThan(0.02)
  })

  const curves = [...LIVES_S.map(withLife), FAST].flatMap((params) =>
    [-5000, -300, 50, 100].flatMap((rho) =>
      [0.02, 0.05].map((dtS) => ({ params, rho, dtS, life: params.promptGenerationTimeS })),
    ),
  )
  test.each(curves)('follows the exact curve (life $life s, $rho pcm, step $dtS s)', (c) => {
    // The criteria allow 2% on the jump and 2% on the period. An error of 2% in the period is an error
    // of 2% in ln(power), so the margin on power grows with ln(power).
    for (const forS of [0.5, 1, 5, 20, 60]) {
      const expected = exact(c.params, [[c.rho, forS]])
      const margin = 0.02 * Math.max(1, Math.abs(Math.log(expected)))
      expect(relativeError(run(c.params, c.dtS, [[c.rho, forS]]), expected)).toBeLessThan(margin)
    }
  })
})

describe('a standard transient', () => {
  // Rods out, rods back, then rods in. By the exact solution: 1.4226, then 1.1339, then 0.5619.
  const transient: Segment[] = [
    [100, 5],
    [0, 5],
    [-300, 5],
  ]
  test('matches the exact solution', () => {
    expect(exact(U235, transient)).toBeCloseTo(0.5619, 4)
    expect(relativeError(run(U235, 0.02, transient), exact(U235, transient))).toBeLessThan(0.01)
  })

  test.each([0.1, 0.05, 0.02])('changes by less than 1%% with half of a %d s step', (dtS) => {
    for (const end of [1, 2, 3]) {
      const part = transient.slice(0, end)
      expect(relativeError(run(U235, dtS / 2, part), run(U235, dtS, part))).toBeLessThan(0.01)
    }
  })
})

describe('hard cases', () => {
  const everywhere = LIVES_S.flatMap((life) => STEPS_S.map((dtS) => ({ life, dtS })))

  test.each(everywhere)('SCRAM stays positive and falls (life $life s, step $dtS s)', (c) => {
    let last = 1
    const params = withLife(c.life)
    const segments: Segment[] = [[-8000, 600]]
    const power = run(params, c.dtS, segments, (now) => {
      expect(now).toBeGreaterThan(0)
      expect(now).toBeLessThanOrEqual(last)
      last = now
    })
    expect(relativeError(power, exact(params, segments))).toBeLessThan(0.05)
  })

  test.each(everywhere)('swings between limits (life $life s, step $dtS s)', ({ life, dtS }) => {
    const segments: Segment[] = Array.from({ length: 40 }, (_, i) => [i % 2 ? -6000 : 500, 0.5])
    run(withLife(life), dtS, segments, (power) => {
      expect(Number.isFinite(power) && power > 0).toBe(true)
    })
  })

  // 650.2 pcm is beta, which is exactly prompt critical.
  test.each([650.2, 655, 700, 750, 1300])(
    '%d pcm, at or above prompt critical, makes power rise',
    (rho) => {
      // Growth is about (rho - beta) / L. For 750 pcm that is 0.000998 / 2e-5 = 50 per second.
      let last = 1
      const forS = 0.5
      const power = run(U235, 0.02, [[rho, forS]], (now) => {
        expect(Number.isFinite(now)).toBe(true)
        expect(now).toBeGreaterThan(last)
        last = now
      })
      // The criterion asks only for a rise. A factor of two in the exponent rules out nonsense.
      const ratio = Math.log(power) / Math.log(exact(U235, [[rho, forS]]))
      expect(ratio).toBeGreaterThan(0.5)
      expect(ratio).toBeLessThan(2)
    },
  )

  test.each(everywhere)(
    'far above prompt critical, power is finite and never falls (life $life s, step $dtS s)',
    ({ life, dtS }) => {
      // Read word for word: "stays finite". With a life of 1e-7 s the exact answer passes the largest
      // number a computer can hold (e^709) in 11 ms, so the code needs an upper limit of some kind.
      let last = 1
      const params = withLife(life)
      const segments: Segment[] = [[1300, 5]]
      run(params, dtS, segments, (now) => {
        expect(Number.isFinite(now)).toBe(true)
        expect(now).toBeGreaterThanOrEqual(last)
        last = now
      })
      expect(last).toBeGreaterThan(10)
    },
  )

  test('comes back down after a burst', () => {
    for (const life of LIVES_S) {
      const params = withLife(life)
      const state = createKinetics(params)
      for (let i = 0; i < 5; i++) stepKinetics(state, params, 1300, 0.02)
      const peak = state.power
      for (let i = 0; i < 5000; i++) stepKinetics(state, params, -5000, 0.02)
      expect(peak).toBeGreaterThan(1)
      expect(state.power).toBeGreaterThan(0)
      expect(state.power).toBeLessThan(peak)
    }
  })

  test('does not change the parameters', () => {
    const params = Object.freeze({
      ...U235,
      beta: Object.freeze([...U235.beta]) as unknown as KineticsParams['beta'],
      lambdaPerS: Object.freeze([...U235.lambdaPerS]) as unknown as KineticsParams['lambdaPerS'],
    })
    expect(run(params, 0.02, [[100, 1]])).toBeGreaterThan(1)
  })
})

/** Added after reading the commit under test, once the fixed timestep was known. */
describe('at the fixed timestep of the engine', () => {
  test('the timestep is short enough for the display and long enough for 60x speed', () => {
    expect(FIXED_STEP_S).toBeGreaterThan(0)
    expect(FIXED_STEP_S).toBeLessThanOrEqual(1 / 60)
  })

  const lives = [2e-5, ...LIVES_S]

  test.each(lives)('power holds for 10 minutes (life %d s)', (life) => {
    expect(Math.abs(run(withLife(life), FIXED_STEP_S, [[0, 600]]) - 1)).toBeLessThan(1e-6)
  })

  test.each(lives)(
    'a sweep through prompt critical matches the exact answer (life %d s)',
    (life) => {
      // Steps of 2.5 pcm from -50 to +1000 pcm, through beta at 650.2 pcm, where (rho - beta) / L is zero
      // and a formula that divides by it can lose accuracy. Compared after 10 steps, while in range.
      const params = withLife(life)
      const forS = 10 * FIXED_STEP_S
      for (let rho = -50; rho <= 1000; rho += 2.5) {
        const expected = exact(params, [[rho, forS]])
        if (!(expected < 1e100)) break
        const power = run(params, FIXED_STEP_S, [[rho, forS]])
        const margin = 0.005 * Math.max(1, Math.log(expected))
        expect(relativeError(power, expected), `${rho} pcm`).toBeLessThan(margin)
      }
    },
  )

  test.each(lives)('halving it changes a SCRAM by less than 1%% (life %d s)', (life) => {
    // The stub PWR drops about 6200 pcm in 2.5 s, so reactivity moves by 12 pcm in each step.
    const params = withLife(life)
    const rho = (timeS: number) => -6200 * Math.min(1, timeS / 2.5)
    const whole = createKinetics(params)
    const half = createKinetics(params)
    for (let i = 0; i < 10 / FIXED_STEP_S; i++) {
      const timeS = i * FIXED_STEP_S
      stepKinetics(whole, params, rho(timeS), FIXED_STEP_S)
      stepKinetics(half, params, rho(timeS), FIXED_STEP_S / 2)
      stepKinetics(half, params, rho(timeS + FIXED_STEP_S / 2), FIXED_STEP_S / 2)
      expect(relativeError(half.power, whole.power)).toBeLessThan(0.01)
    }
  })

  test.each(lives)('a day after a SCRAM, power is still a positive number (life %d s)', (life) => {
    const params = withLife(life)
    const state = createKinetics(params)
    for (let i = 0; i < 86_400; i++) stepKinetics(state, params, -6200, 1)
    expect(state.power).toBeGreaterThan(0)
    for (const c of state.precursors) expect(c).toBeGreaterThanOrEqual(0)
  })
})
