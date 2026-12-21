/**
 * Shared helpers for the verifier tests of steps 2.0 and 2.1. The theory comes from point kinetics and
 * the Way-Wigner formula, not from the engine. The drivers use only the public engine API
 * (`step` and `snapshot`), the data types and the unit conversions.
 *
 * Point kinetics with a source, in generation time form (Lambda = prompt neutron generation time):
 *   dn/dt   = (rho - beta) n / Lambda + sum(lambda_i c_i) + S
 *   dc_i/dt = beta_i n / Lambda - lambda_i c_i
 *
 * Steady state below critical (rho < 0): c_i = beta_i n / (lambda_i Lambda), so sum(lambda_i c_i) is
 * beta n / Lambda, and the first line becomes 0 = rho n / Lambda + S. So n = -S Lambda / rho.
 *
 * Stable period above critical: try n ~ exp(omega t). The inhour equation is
 *   rho = omega Lambda + sum(beta_i omega / (omega + lambda_i)),
 * which rises with omega for omega > 0, so it has one positive root. The stable period is 1 / omega.
 * Example with the Keepin U-235 groups in the stub PWR (Lambda = 2e-5 s, beta = 0.006502) and
 * rho = +300 pcm: omega = 0.14126 per s, so the period is 7.079 s (worked by bisection, and checked by
 * hand: the six terms at omega = 0.1413 add up to 0.002997).
 *
 * Below critical the slowest mode lies between -lambda_1 and 0. For the same groups it decays with a
 * time constant of 85 s at -500 pcm and 81 s at -6000 pcm. Half an hour is over 20 of those, so the
 * start state has shrunk by exp(-21) = 8e-10 and only the source-driven level is left.
 */
import type {
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  KineticsParams,
  ReactorControls,
  ReactorEngine,
  ReactorPhysics,
  ReadoutId,
} from '../../src/data/types'
import { toEngine } from '../../src/data/units'
import { FIXED_STEP_S } from '../../src/physics/engine'
import { SOURCE_FIELD } from './neutronSourceField'

/** 1 pcm in dk/k. */
export const PCM = 1e-5

export const totalBeta = (k: KineticsParams): number => k.beta.reduce((sum, b) => sum + b, 0)

/** The right side of the inhour equation, dk/k, for a growth rate omega in 1/s. */
export function inhourReactivity(k: KineticsParams, omegaPerS: number): number {
  let rho = omegaPerS * k.promptGenerationTimeS
  for (let i = 0; i < 6; i++) {
    const beta = k.beta[i] ?? 0
    const lambda = k.lambdaPerS[i] ?? 1
    rho += (beta * omegaPerS) / (omegaPerS + lambda)
  }
  return rho
}

/** Stable period for a positive reactivity, s. Bisection on (0, rho / Lambda], where the root must lie. */
export function stablePeriodS(k: KineticsParams, rhoPcm: number): number {
  const rho = rhoPcm * PCM
  if (!(rho > 0)) throw new Error(`stable period needs a positive reactivity, not ${rhoPcm} pcm`)
  let low = 0
  let high = rho / k.promptGenerationTimeS
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2
    if (inhourReactivity(k, middle) < rho) low = middle
    else high = middle
  }
  return 2 / (low + high)
}

/** Time constant of the slowest mode below critical, s. The root lies between -lambda_min and 0. */
export function slowestDecayTimeS(k: KineticsParams, rhoPcm: number): number {
  const rho = rhoPcm * PCM
  if (!(rho < 0)) throw new Error(`needs a negative reactivity, not ${rhoPcm} pcm`)
  const lambdaMin = Math.min(...k.lambdaPerS)
  let low = -lambdaMin * (1 - 1e-12)
  let high = 0
  // On this branch the inhour value rises with omega, from minus infinity near -lambda_min to 0 at 0.
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2
    if (inhourReactivity(k, middle) < rho) low = middle
    else high = middle
  }
  return -2 / (low + high)
}

/** Steady fission level below critical with a source S (fraction of rated per s): -S Lambda / rho. */
export const sourceDrivenLevel = (k: KineticsParams, sourcePerS: number, rhoPcm: number): number =>
  (-sourcePerS * k.promptGenerationTimeS) / (rhoPcm * PCM)

/**
 * Way-Wigner decay heat as a fraction of the power before shutdown, t seconds after shutdown, after
 * T seconds at that power: 0.0622 (t^-0.2 - (t + T)^-0.2). Way and Wigner, Physical Review 73 (1948)
 * 1318, in the form given in most reactor physics texts (for example Glasstone and Sesonske).
 * Example: t = 10 s, T = 3.15e7 s (one year) gives 0.0622 x (0.63096 - 0.03166) = 0.03728.
 */
export const wayWigner = (tS: number, operatingS: number): number =>
  0.0622 * (tS ** -0.2 - (tS + operatingS) ** -0.2)

// Neutron source field ----------------------------------------------------------------------------

type Loose = Readonly<Record<string, unknown>>

const isLoose = (value: unknown): value is Loose => typeof value === 'object' && value !== null

/** The data with the source set to S (fraction of rated per s), at the path in `neutronSourceField.ts`. */
export function withSource(
  physics: ReactorPhysics,
  sourcePerS: number | undefined,
): ReactorPhysics {
  const set = (node: unknown, keys: readonly string[]): Loose => {
    const copy: Record<string, unknown> = isLoose(node) ? { ...node } : {}
    const [key, ...rest] = keys
    if (key === undefined) return copy
    if (rest.length === 0) {
      if (sourcePerS === undefined) delete copy[key]
      else copy[key] = sourcePerS * SOURCE_FIELD.valuePerUnitS
    } else copy[key] = set(copy[key], rest)
    return copy
  }
  return set(physics, SOURCE_FIELD.path) as unknown as ReactorPhysics
}

/** The source in the data as S (fraction of rated per s), or undefined if the data leaves it out. */
export function sourceOf(physics: ReactorPhysics): number | undefined {
  let node: unknown = physics
  for (const key of SOURCE_FIELD.path) {
    if (!isLoose(node)) return undefined
    node = node[key]
  }
  return typeof node === 'number' ? node / SOURCE_FIELD.valuePerUnitS : undefined
}

// Engine drivers -----------------------------------------------------------------------------------

export const stepsIn = (seconds: number): number => Math.round(seconds / FIXED_STEP_S)

/** Step the engine for a time with fixed inputs. Calls `every` once per `sampleS` of simulated time. */
export function run(
  engine: ReactorEngine,
  seconds: number,
  inputs: EngineInputs,
  every?: (snapshot: EngineSnapshot) => void,
  sampleS = 1,
): EngineSnapshot {
  const steps = stepsIn(seconds)
  const sampleEvery = Math.max(1, stepsIn(sampleS))
  for (let i = 1; i <= steps; i++) {
    engine.step(FIXED_STEP_S, inputs)
    if (every && i % sampleEvery === 0) every(engine.snapshot())
  }
  return engine.snapshot()
}

export function read(snapshot: EngineSnapshot, id: ReadoutId): number {
  const value = snapshot.readouts[id]
  if (value === undefined) throw new Error(`no readout "${id}"`)
  return value
}

/** Every number in the snapshot that must be finite. The period may be Infinity, never NaN. */
export function nonFinite(snapshot: EngineSnapshot): string[] {
  const bad: string[] = []
  for (const [id, value] of Object.entries(snapshot.readouts)) {
    if (id === 'period' ? Number.isNaN(value) : !Number.isFinite(value)) bad.push(`${id}=${value}`)
  }
  for (const [id, value] of Object.entries(snapshot.reactivityPcm)) {
    if (!Number.isFinite(value)) bad.push(`reactivity.${id}=${value}`)
  }
  for (const [id, value] of Object.entries({
    timeS: snapshot.timeS,
    fissionFraction: snapshot.fissionFraction,
    rodWithdrawal: snapshot.rodWithdrawal,
    shutdownRodWithdrawal: snapshot.shutdownRodWithdrawal,
    turbineFlowFraction: snapshot.turbineFlowFraction,
  })) {
    if (!Number.isFinite(value)) bad.push(`${id}=${value}`)
  }
  for (const [id, value] of Object.entries(snapshot.inputs)) {
    if (!Number.isFinite(value)) bad.push(`inputs.${id}=${value}`)
  }
  if (snapshot.fissionFraction < 0) bad.push(`fissionFraction=${snapshot.fissionFraction} < 0`)
  return bad
}

export interface SliderRange {
  readonly input: EngineInputId
  readonly min: number
  readonly max: number
  readonly default: number
}

/** The sliders of a reactor in engine units. */
export const slidersOf = (controls: ReactorControls): SliderRange[] =>
  controls.controls.flatMap((c) =>
    c.kind === 'slider'
      ? [
          {
            input: c.input,
            min: toEngine(c.min, c.unit),
            max: toEngine(c.max, c.unit),
            default: toEngine(c.default, c.unit),
          },
        ]
      : [],
  )

/** Slider defaults in engine units, as the page loads them. */
export function defaultsOf(controls: ReactorControls): EngineInputs {
  const out: Partial<Record<EngineInputId, number>> = {}
  for (const slider of slidersOf(controls)) out[slider.input] = slider.default
  return out
}

/**
 * The slider settings with the most negative reactivity, worked out from the signs in the data, not by
 * running the engine:
 * - rods at the slider minimum (fully in, or as far as the slider goes);
 * - an input with a straight-line worth (such as boron) at the end where its worth is most negative;
 * - inlet or feedwater temperature at the hot end if the coolant coefficient is negative (the water in
 *   the core follows the inlet once fission has stopped), and at the cold end if it is positive;
 * - load at the low end if the coolant coefficient is negative, because less heat is taken out and the
 *   water stays hotter, and at the high end if it is positive;
 * - every other input, such as coolant flow, at its default, because its sign is not clear.
 */
export function deepestSliderInputs(
  physics: ReactorPhysics,
  controls: ReactorControls,
): EngineInputs {
  const chosen: Partial<Record<EngineInputId, number>> = { ...defaultsOf(controls) }
  const coolantNegative = physics.feedback.coolantPcmPerK < 0
  for (const slider of slidersOf(controls)) {
    const linear = physics.feedback.linearPcm?.[slider.input]
    const hot = coolantNegative ? slider.max : slider.min
    if (slider.input === 'rodWithdrawal') chosen[slider.input] = slider.min
    else if (linear !== undefined && linear !== 0) {
      chosen[slider.input] = linear < 0 ? slider.max : slider.min
    } else if (slider.input === 'inletTemperatureK' || slider.input === 'feedwaterTemperatureK') {
      chosen[slider.input] = hot
    } else if (slider.input === 'load')
      chosen[slider.input] = coolantNegative ? slider.min : slider.max
  }
  return chosen
}

export interface RestartResult {
  /** Reactivity came within the band around the target. */
  readonly reachedTarget: boolean
  /** From the start of the withdrawal to the first time fission power is at 1% or more, s. */
  readonly timeTo1PercentS: number | null
  /** e-folding time of fission power in the measuring window, s. */
  readonly measuredPeriodS: number | null
  /** Mean total reactivity in the window, pcm. */
  readonly meanRhoPcm: number | null
  /** Largest distance of the reactivity from the target in the window, pcm. */
  readonly worstRhoErrorPcm: number | null
  /** ln(end power / start power) in the window. */
  readonly windowEfolds: number
  readonly scrammed: boolean
  readonly bad: readonly string[]
  readonly finalRodWithdrawal: number
}

/**
 * Withdraw the rods until the total reactivity is at the target, then hold it there with the rods while
 * power rises. Only the rod slider moves. Each step sets the rod slider to the real rod position plus
 * GAIN x (target - reactivity), so the rods move at the data's speed while far away and stop smoothly
 * near the target. With GAIN = 1e-5 per pcm and a rod worth slope up to 20,000 pcm per unit, one step
 * removes at most 20% of the error, so the loop is stable.
 *
 * The period is measured from 40 s after the reactivity first reaches the band, until fission power
 * reaches 3%. Above that, feedback grows fast enough that the rods, at the data's speed, may lag the
 * target by more than a few pcm. By then the other modes have faded: the nearest one dies at least as fast as
 * exp(-lambda_1 t) while the main one grows, so after 40 s at +300 pcm (stub PWR) it is
 * exp(-(0.141 + 0.0124) x 40) = 0.2% of its start size, compared with the main mode.
 */
export function restartWithRods(
  engine: ReactorEngine,
  hold: EngineInputs,
  targetPcm: number,
  options: { maxS?: number; settleS?: number; bandPcm?: number; endFraction?: number } = {},
): RestartResult {
  const GAIN = 1e-5
  const maxS = options.maxS ?? 700
  const settleS = options.settleS ?? 40
  const band = options.bandPcm ?? 3
  const endFraction = options.endFraction ?? 0.03
  const start = engine.snapshot()
  const t0 = start.timeS
  let reachedAt: number | null = null
  let timeTo1PercentS: number | null = null
  let window: { t: number; p: number } | null = null
  let windowEnd: { t: number; p: number } | null = null
  let rhoSum = 0
  let rhoCount = 0
  let worst = 0
  let bad: string[] = []
  let now = start
  for (let i = 0; i < stepsIn(maxS); i++) {
    const err = targetPcm - now.reactivityPcm.total
    const target = Math.min(1, Math.max(0, now.rodWithdrawal + GAIN * err))
    engine.step(FIXED_STEP_S, { ...hold, rodWithdrawal: target })
    now = engine.snapshot()
    const t = now.timeS - t0
    bad = nonFinite(now)
    if (bad.length > 0 || now.scram !== null) break
    const p = now.fissionFraction
    const error = Math.abs(targetPcm - now.reactivityPcm.total)
    if (reachedAt === null && error <= band) reachedAt = t
    if (timeTo1PercentS === null && p >= 0.01) timeTo1PercentS = t
    if (reachedAt !== null && t >= reachedAt + settleS) {
      if (window === null) window = { t, p }
      rhoSum += now.reactivityPcm.total
      rhoCount++
      worst = Math.max(worst, error)
      if (p >= endFraction) {
        windowEnd = { t, p }
        break
      }
    }
  }
  if (window !== null && windowEnd === null)
    windowEnd = { t: now.timeS - t0, p: now.fissionFraction }
  const efolds = window && windowEnd ? Math.log(windowEnd.p / window.p) : 0
  return {
    reachedTarget: reachedAt !== null,
    timeTo1PercentS,
    measuredPeriodS: window && windowEnd && efolds > 0 ? (windowEnd.t - window.t) / efolds : null,
    meanRhoPcm: rhoCount > 0 ? rhoSum / rhoCount : null,
    worstRhoErrorPcm: rhoCount > 0 ? worst : null,
    windowEfolds: efolds,
    scrammed: now.scram !== null,
    bad,
    finalRodWithdrawal: now.rodWithdrawal,
  }
}
