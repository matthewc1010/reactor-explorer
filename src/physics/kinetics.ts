import type { KineticsParams } from '../data/types'

/**
 * Point kinetics with six delayed neutron groups.
 *
 *   dP/dt   = a P + S,   a = (reactivity - beta) / generation time,   S = sum(lambda_i C_i)
 *   dC_i/dt = (beta_i / generation time) P - lambda_i C_i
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
 * Power limits, as a fraction of rated. They are guards for the arithmetic, not physics. With fixed
 * reactivity above prompt critical, the true answer grows past the largest number a computer can
 * hold, and in a very long shutdown it fades to zero. Both limits leave room for later sums in watts.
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

  let betaTotal = 0
  let coupling = 0
  let source = 0
  for (let i = 0; i < GROUPS; i++) {
    betaTotal += beta[i]!
    coupling += (beta[i]! * lambdaPerS[i]!) / promptGenerationTimeS
    source += lambdaPerS[i]! * precursors[i]!
  }
  const promptRate = (reactivityPcm * PCM - betaTotal) / promptGenerationTimeS

  // Below prompt critical the growth is slow and one step is enough. Near and above it, the step
  // shrinks.
  const growthRate = growthBound(promptRate, coupling)
  const steps = Math.max(1, Math.ceil((growthRate * dtS) / MAX_GROWTH_PER_STEP))
  const h = dtS / steps

  // Weights for the prompt part. p1, p2 and p3 are the usual phi functions: p2 = (p1 - 1) / z and
  // p3 = (p2 - 1/2) / z, with series near zero, where the subtractions would lose accuracy.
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
    // NEUTRON SOURCE: a constant source would be added to `source` and `newSource`. It is not built:
    // it waits for the owner's decision.
    let decayedSource = 0
    for (let i = 0; i < GROUPS; i++) decayedSource += lambdaPerS[i]! * precursors[i]! * decay[i]!

    // The average power is known + h x p3 x newSource. Put it into the source equation and solve.
    const known = p1 * power + h * (p2 - p3) * source
    const newSource = (decayedSource + sourceGain * known) / denominator
    const averagePower = Math.min(MAX_POWER, known + h * p3 * newSource)

    power = growth * power + h * ((p1 - p2) * source + p2 * newSource)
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
