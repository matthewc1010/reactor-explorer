/** Longest step that moving parts take. A tab that was hidden comes back with one very long frame. */
const LONGEST_STEP_S = 0.1

/**
 * Adds movement to a position that repeats after `period`. Speed changes the next step only, so a new
 * speed never makes anything jump. Nothing moves at speed 0.
 */
export function advance(position: number, speed: number, deltaS: number, period: number): number {
  const next = position + speed * Math.min(deltaS, LONGEST_STEP_S)
  return ((next % period) + period) % period
}

/**
 * Moves a heavy part's speed towards its goal. Run down can be slower than spin up, because only
 * friction stops a turbine. The time is how long it takes to close about two thirds of the gap.
 */
export function coast(
  speed: number,
  goal: number,
  deltaS: number,
  spinUpS: number,
  runDownS: number,
): number {
  const time = goal > speed ? spinUpS : runDownS
  if (time <= 0) return goal
  const next = goal + (speed - goal) * Math.exp(-Math.min(deltaS, LONGEST_STEP_S) / time)
  return Math.abs(next - goal) < 1e-3 ? goal : next
}
