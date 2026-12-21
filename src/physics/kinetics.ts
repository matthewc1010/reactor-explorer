import type { KineticsParams } from '../data/types'

/**
 * Point kinetics with six delayed neutron groups and a constant neutron source.
 *
 *   dP/dt   = a P + S + Q,   a = (reactivity - f - beta) / generation time,   S = sum(lambda_i C_i)
 *   dC_i/dt = (beta_i / generation time) P - lambda_i C_i
 *
 * Q is the source, as a fraction of the full-power neutron population each second (1/s). It comes from
 * `kinetics.neutronSourcePerS` in the reactor data. f = Q x generation time is the same source with no
 * unit: source neutrons each second as a share of the neutrons that fission makes each second at rated
 * power. See `DEFAULT_SOURCE_SHARE` below.
 *
 * Why the f inside a. Reactivity in this engine is measured from the reference point, and the
 * reference point must be an exact steady state at rated power. With a source, a steady reactor sits
 * a hair below critical: by exactly f (dk/k), which is 0.00001 pcm for the default. So the kinetics
 * subtracts f, and power 1 with the precursors in balance stays exactly steady at zero reactivity.
 * Below critical, power settles at P = Q x generation time / (f - reactivity) = f / (f - reactivity).
 * Far from zero, this is the usual P = -Q x generation time / reactivity, to 1 part in 50 million at
 * -500 pcm with the default.
 *
 * The equations are stiff: the prompt part settles in microseconds to milliseconds, the delayed
 * part in seconds to minutes. The method is an exponential one. It solves the prompt part exactly
 * and treats only S, which changes slowly, as a straight line across the step. With the precursors
 * eliminated, one linear equation for the new S is left.
 *
 * Why not backward Euler, the first plan: it is first order, so it gets the speed of a prompt
 * critical rise wrong by several percent even with ten steps in each e-fold. This method is second
 * order and exact for the prompt rise. It also keeps a steady state exactly (to rounding), and every
 * term in it is positive, so power and precursors stay positive.
 */
export interface KineticsState {
  /** Fission power as a fraction of rated power. */
  power: number
  /** Precursors in each group, in the same unit as power. In equilibrium: beta / (generation time x lambda). */
  precursors: number[]
}

/**
 * The shared default source, used when the reactor data leaves out `neutronSourcePerS`. It is set as
 * the share f (no unit, see above), so that it means the same for every design. The source in 1/s is
 * then f / generation time: a fast core with a short generation time gets a larger value in 1/s, and
 * the same shut down power.
 *
 * Approximate, chosen to give a believable shut down level, not taken from one plant. In a
 * Westinghouse PWR the source range covers six decades of counts. The intermediate range comes on
 * scale at about 1e3 counts each second and covers eight decades (1e-11 to 1e-3 A) up to full power
 * (USNRC Technical Training Center, Westinghouse Technology Systems Manual, section 9.1, "Excore
 * Nuclear Instrumentation", ML11223A263). So 1e3 counts each second is roughly 1e-8 of rated power,
 * and one count each second roughly 1e-11.
 *
 * This default gives 2e-9 of rated power at -5000 pcm (k = 0.95), about 200 counts each second. It
 * stays above 1e-10 for any shutdown up to 100000 pcm, and below 1e-6 for any shutdown deeper than
 * 10 pcm. At rated power it is worth f = 0.00001 pcm, far too little to see. For the stub PWR's
 * generation time of 2e-5 s it is 5e-6 per second.
 */
export const DEFAULT_SOURCE_SHARE = 1e-10

/**
 * The source Q for these parameters, as a fraction of the full-power neutron population each second.
 * Throws if the data gives a negative value or one that is not a number.
 */
export function neutronSourcePerS(params: KineticsParams): number {
  const perS = params.neutronSourcePerS ?? DEFAULT_SOURCE_SHARE / params.promptGenerationTimeS
  if (!Number.isFinite(perS) || perS < 0) {
    throw new RangeError(`The neutron source must be zero or more, not ${perS}`)
  }
  return perS
}

/**
 * Power limits, as a fraction of rated. They are guards for the arithmetic, not physics. With fixed
 * reactivity above prompt critical, the true answer grows past the largest number a computer can
 * hold. With no source (f = 0), a very long shutdown fades to zero. With a source, power stops at the
 * source level instead, far above the lower limit. Both limits leave room for later sums in watts.
 */
const MAX_POWER = 1e200
const MIN_POWER = 1e-200

/**
 * The most e-folds of growth in one internal step. Any value up to 1 keeps the equation for S
 * solvable (its denominator stays above 1/4). This small value is for accuracy.
 */
const MAX_GROWTH_PER_STEP = 0.1

const GROUPS = 6
const PCM = 1e-5

// Work space, so that a step creates no objects. It holds nothing between calls.
const decay = new Float64Array(GROUPS)
const gain = new Float64Array(GROUPS)

/** (e^z - 1) / z. The average of e^(z s) for s from 0 to 1. */
function phi1(z: number): number {
  return z === 0 ? 1 : Math.expm1(z) / z
}

export function createKinetics(params: KineticsParams): KineticsState {
  return {
    power: 1,
    precursors: params.beta.map(
      (beta, i) => beta / (params.promptGenerationTimeS * params.lambdaPerS[i]!),
    ),
  }
}

/** Upper bound on the growth rate w, from the inhour equation: w <= prompt rate + coupling / w. */
function growthBound(promptRate: number, coupling: number): number {
  return (promptRate + Math.sqrt(promptRate * promptRate + 4 * coupling)) / 2
}

/** The fastest that power can grow at this reactivity, 1/s. Never below zero. */
export function maxGrowthRatePerS(params: KineticsParams, reactivityPcm: number): number {
  let betaTotal = 0
  let coupling = 0
  for (let i = 0; i < GROUPS; i++) {
    betaTotal += params.beta[i]!
    coupling += (params.beta[i]! * params.lambdaPerS[i]!) / params.promptGenerationTimeS
  }
  return growthBound((reactivityPcm * PCM - betaTotal) / params.promptGenerationTimeS, coupling)
}

/**
 * Moves the state on by `dtS` seconds, with reactivity held still. Changes `state` in place.
 *
 * Reactivity cannot change inside one call. Above prompt critical, power grows by a factor of
 * exp((reactivity - beta) / generation time x dtS) before feedback can act. For a fast reactor that
 * can be many factors of ten in one fixed step. So near and above beta, the engine splits its step
 * and updates the fuel temperature and the reactivity between calls.
 *
 * Throws if reactivity is not a finite number, because that is always a bug somewhere else.
 */
export function stepKinetics(
  state: KineticsState,
  params: KineticsParams,
  reactivityPcm: number,
  dtS: number,
): void {
  if (!Number.isFinite(reactivityPcm)) {
    throw new RangeError(`Reactivity must be a number, not ${reactivityPcm}`)
  }
  const { precursors } = state
  const { beta, lambdaPerS, promptGenerationTimeS } = params
  /** Q, the external source, 1/s. */
  const external = neutronSourcePerS(params)
  /** f, the same source as a share of fission neutrons at rated power, no unit. */
  const sourceFraction = external * promptGenerationTimeS

  let betaTotal = 0
  let coupling = 0
  let source = 0
  for (let i = 0; i < GROUPS; i++) {
    betaTotal += beta[i]!
    coupling += (beta[i]! * lambdaPerS[i]!) / promptGenerationTimeS
    source += lambdaPerS[i]! * precursors[i]!
  }
  const promptRate = (reactivityPcm * PCM - sourceFraction - betaTotal) / promptGenerationTimeS

  // Below prompt critical the growth is slow and one step is enough. Near and above it, the step
  // shrinks.
  const growthRate = growthBound(promptRate, coupling)
  const steps = Math.max(1, Math.ceil((growthRate * dtS) / MAX_GROWTH_PER_STEP))
  const h = dtS / steps

  // Weights for the prompt part. p1, p2 and p3 are the usual phi functions: p2 = (p1 - 1) / z and
  // p3 = (p2 - 1/2) / z, with series near zero, where the subtractions would lose accuracy.
  // The constant source Q is exact with these weights: it adds h x p1 x Q to the power at the end of
  // the step, and h x p2 x Q to the average power.
  const z = promptRate * h
  const small = Math.abs(z) < 0.01
  const growth = Math.exp(z)
  const p1 = phi1(z)
  const p2 = small ? 1 / 2 + z * (1 / 6 + z * (1 / 24 + z / 120)) : (p1 - 1) / z
  const p3 = small ? 1 / 6 + z * (1 / 24 + z * (1 / 120 + z / 720)) : (p2 - 1 / 2) / z

  // A group keeps `decay` of its precursors in one step, and gains `gain` x the average power.
  let sourceGain = 0
  for (let i = 0; i < GROUPS; i++) {
    const y = -lambdaPerS[i]! * h
    decay[i] = Math.exp(y)
    gain[i] = (beta[i]! / promptGenerationTimeS) * h * phi1(y)
    sourceGain += lambdaPerS[i]! * gain[i]!
  }
  const denominator = 1 - sourceGain * h * p3

  let power = state.power
  for (let step = 0; step < steps; step++) {
    let decayedSource = 0
    for (let i = 0; i < GROUPS; i++) decayedSource += lambdaPerS[i]! * precursors[i]! * decay[i]!

    // The average power is known + h x p3 x newSource. Put it into the source equation and solve.
    const known = p1 * power + h * ((p2 - p3) * source + p2 * external)
    const newSource = (decayedSource + sourceGain * known) / denominator
    const averagePower = Math.min(MAX_POWER, known + h * p3 * newSource)

    power = growth * power + h * ((p1 - p2) * source + p2 * newSource + p1 * external)
    power = Math.min(MAX_POWER, Math.max(MIN_POWER, power))

    source = 0
    for (let i = 0; i < GROUPS; i++) {
      precursors[i] = precursors[i]! * decay[i]! + gain[i]! * averagePower
      source += lambdaPerS[i]! * precursors[i]!
    }

    // At the ceiling and still growing, so stop here. This bounds the work in one call. The
    // precursors miss the rest of the step, which does not matter this far outside real physics.
    if (power === MAX_POWER && promptRate > 0) break
  }
  state.power = power
}
