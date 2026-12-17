import type { EngineInputId, EngineSnapshot } from '../data/types'

/**
 * Where an input really is now, for the "now" mark on its slider. Most inputs follow their slider at a
 * limited speed, and the engine gives their position in `inputs`. The rods are different: a SCRAM drops
 * them whatever the slider says, so their mark shows the real rod position, which is also what the 3D
 * rods show. Undefined before the first snapshot, or when the engine does not use the input.
 */
export function actualInput(
  snapshot: EngineSnapshot | null,
  input: EngineInputId,
): number | undefined {
  if (!snapshot) return undefined
  return input === 'rodWithdrawal' ? snapshot.rodWithdrawal : snapshot.inputs[input]
}
