/**
 * Decay heat: heat from fission products, which goes on after the chain reaction stops.
 *
 * The target is the Way-Wigner formula, an approximation for the heat after a time T at power:
 *
 *   heat / power before shutdown = 0.0622 x (t^-0.2 - (t + T)^-0.2)
 *
 * with t the time since shutdown and T the time at power, both in seconds. A formula in t only works
 * if fission stops at once. So the heat is stored in groups, and each one moves towards (its share x
 * fission rate) at its own rate. After fission stops, each group fades as an exponential, and their
 * sum follows the formula. The rules are above `ThermalParams` in `src/data/types.ts`.
 *
 * Slow groups: t^-0.2 is exactly the integral over ln(x) of x^0.2 exp(-x t) / gamma(0.2). A sum over
 * evenly spaced ln(x) is very close to it. That gives each share from its rate, for any T.
 *
 * Two fast groups: the total must be the formula's value at 1 s, not the infinite value at 0 s. The
 * rates and the share below are a numerical fit for that (largest error 4.2%, from 1 s to 24 hours,
 * for T from one day to 16 years). The fastest share comes out negative. It has to: with positive
 * shares only, staying within 5% at 1 s forces an error above 5% at 3 s. It makes new heat appear
 * after a short delay. The heat itself never becomes negative, which has its own test.
 */
const WAY_WIGNER = 0.0622
const GAMMA_OF_0_2 = 4.590843712

const SLOW_RATE_PER_S = 0.4227
const SLOW_RATIO = 7
const FAST_RATE_PER_S = 0.5138
/** Share of the second fast group, as a fraction of 0.0622. */
const FAST_SHARE = 0.2884
const FASTEST_RATE_PER_S = 0.7968

export interface DecayHeatModel {
  readonly ratesPerS: readonly number[]
  /** Heat of each group at steady full power, as a fraction of rated power. */
  readonly shares: readonly number[]
}

export interface DecayHeatState {
  /** Heat from each group now, as a fraction of rated power. */
  readonly groups: number[]
  total: number
}

/** Decay heat at steady full power, as a fraction of rated power: Way-Wigner at one second. */
export function decayHeatShare(operatingTimeS: number): number {
  return WAY_WIGNER * (1 - (1 + operatingTimeS) ** -0.2)
}

export function createDecayHeatModel(operatingTimeS: number): DecayHeatModel {
  const ratesPerS = [FASTEST_RATE_PER_S, FAST_RATE_PER_S]
  const shares = [0, WAY_WIGNER * FAST_SHARE]
  // Groups much slower than the time at power have had no time to fill, so stop there.
  for (let rate = SLOW_RATE_PER_S; rate * operatingTimeS > 0.02; rate /= SLOW_RATIO) {
    const filled = -Math.expm1(-rate * operatingTimeS)
    ratesPerS.push(rate)
    shares.push((WAY_WIGNER * rate ** 0.2 * filled * Math.log(SLOW_RATIO)) / GAMMA_OF_0_2)
  }
  shares[0] = decayHeatShare(operatingTimeS) - shares.reduce((sum, share) => sum + share, 0)
  return { ratesPerS, shares }
}

/** Every group full, as after a long time at 100% power. */
export function createDecayHeat({ shares }: DecayHeatModel): DecayHeatState {
  return { groups: [...shares], total: shares.reduce((sum, share) => sum + share, 0) }
}

/** Moves the heat on by `dtS` seconds, with the fission rate held still. Changes `state` in place. */
export function stepDecayHeat(
  state: DecayHeatState,
  { ratesPerS, shares }: DecayHeatModel,
  fissionFraction: number,
  dtS: number,
): void {
  const { groups } = state
  let total = 0
  for (let i = 0; i < groups.length; i++) {
    groups[i]! += (shares[i]! * fissionFraction - groups[i]!) * -Math.expm1(-ratesPerS[i]! * dtS)
    total += groups[i]!
  }
  state.total = total
}
