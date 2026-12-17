import type { ReactorPhysics } from '../data/types'
import { createEngine, FIXED_STEP_S } from '../physics/engine'
import type { SimulationStoreApi } from '../store/simulation'

/**
 * One frame counts at most this much wall time, ms. A tab that comes back after a long time hidden, or
 * a frame that the browser held up, then moves the simulation on by a short time and not in one jump.
 */
export const MAX_FRAME_MS = 100

/** Below this share of a step, a rounding error is not a missing step. */
const STEP_TOLERANCE = 1e-9

export interface SimulationLoop {
  /** Run the queued commands, then move the engine on by the wall time since the last frame, ms. */
  frame(elapsedMs: number): void
  /** Stop for good. Later frames do nothing. */
  dispose(): void
}

/**
 * Runs one engine on its fixed timestep, apart from the frame rate. Each frame turns wall time x speed
 * into whole fixed steps, and carries the rest over to the next frame. It reads the slider targets and
 * the commands from the store, and writes one snapshot back per frame.
 *
 * The store must already hold this reactor (`load`). The loop publishes a snapshot at once, so every
 * readout has a value from the first frame.
 */
export function createSimulationLoop(
  store: SimulationStoreApi,
  physics: ReactorPhysics,
): SimulationLoop {
  const engine = createEngine(physics)
  // A number that changes lives in an object, so the engine updates it in place (see engine.ts).
  const state = {
    /** Simulated time owed to the engine that is less than one step, s. */
    carryS: 0,
    disposed: false,
  }

  // Reused on every frame, so a frame makes no objects apart from the snapshot. The store keeps this
  // stats object and the loop updates it in place, so read it with `getState()`.
  const stats = { stepsPerFrame: 0, frameCostMs: 0 }
  const sameRun = { newRun: false, stats }
  const nextRun = { newRun: true, stats }

  store.getState().publish(engine.snapshot())

  function frame(elapsedMs: number) {
    if (state.disposed) return
    const { speed, takeCommands, publish } = store.getState()

    let newRun = false
    const commands = takeCommands()
    for (const command of commands) {
      if (command.kind === 'scram') engine.scram('manual')
      else if (command.kind === 'action') engine.setAction(command.action, command.active)
      else {
        engine.reset()
        state.carryS = 0
        newRun = true
      }
    }

    // NaN and negative times count as no time. Infinity, like any long gap, counts as the cap, and
    // nothing past the cap is saved for later.
    const wallS = elapsedMs > 0 ? Math.min(MAX_FRAME_MS, elapsedMs) / 1000 : 0
    const owedS = state.carryS + wallS * speed
    const steps = Math.floor(owedS / FIXED_STEP_S + STEP_TOLERANCE)
    state.carryS = Math.max(0, owedS - steps * FIXED_STEP_S)
    if (steps === 0 && commands.length === 0) return

    // Read after the commands, so that a reset steps with the defaults it put back.
    const { targets } = store.getState()
    const startMs = performance.now()
    for (let i = 0; i < steps; i++) engine.step(FIXED_STEP_S, targets)
    stats.frameCostMs = performance.now() - startMs
    stats.stepsPerFrame = steps

    publish(engine.snapshot(), newRun ? nextRun : sameRun)
  }

  return {
    frame,
    dispose() {
      state.disposed = true
    },
  }
}
