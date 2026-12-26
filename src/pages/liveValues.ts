import type { EngineInputId, EngineSnapshot } from '../data/types'

/**
 * Where an input really is now, for the "now" mark on its slider. Undefined before the first
 * snapshot, or when the engine does not use the input.
 *
 * - Most inputs follow their slider at a limited speed, and the engine gives their position in
 *   `inputs`.
 * - The rods are different: a SCRAM drops them whatever the slider says, so their mark shows the real
 *   rod position, which is also what the 3D rods show.
 * - Coolant flow changes at once in `inputs`, but the pumps take time to speed up or run down. Its
 *   mark shows the real flow through the core, from the `coolantFlow` readout. That includes natural
 *   circulation, so with the pumps slow the real flow can stay above the slider.
 */
export function actualInput(
  snapshot: EngineSnapshot | null,
  input: EngineInputId,
): number | undefined {
  if (!snapshot) return undefined
  if (input === 'rodWithdrawal') return snapshot.rodWithdrawal
  if (input === 'coolantFlow') return snapshot.readouts.coolantFlow ?? snapshot.inputs.coolantFlow
  return snapshot.inputs[input]
}
