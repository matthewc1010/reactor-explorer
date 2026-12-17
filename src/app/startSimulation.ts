import type { EngineInputId, ReactorControls, ReactorData } from '../data/types'
import { toEngine } from '../data/units'
import type { SimulationStoreApi } from '../store/simulation'
import { subscribeToTicker } from '../ui/ticker'
import { createSimulationLoop } from './simulationLoop'

/** The default of every slider, in engine units. A reset goes back to these. */
export function controlDefaults({
  controls,
}: ReactorControls): Partial<Record<EngineInputId, number>> {
  const defaults: Partial<Record<EngineInputId, number>> = {}
  for (const control of controls) {
    if (control.kind === 'slider') defaults[control.input] = toEngine(control.default, control.unit)
  }
  return defaults
}

/**
 * Opens a reactor in the store and runs its simulation from the shared animation frame loop, which
 * stops while the tab is hidden. Returns a function that stops it for good and closes the reactor, so
 * that no old loop is left running.
 */
export function startSimulation(store: SimulationStoreApi, data: ReactorData): () => void {
  store.getState().load(data.meta.id, controlDefaults(data.controls))
  const loop = createSimulationLoop(store, data.physics)
  const clock = { lastMs: Number.NaN }

  const leave = subscribeToTicker(() => {
    const nowMs = performance.now()
    // The first frame only starts the clock. The loop caps a long gap, such as a hidden tab.
    loop.frame(Number.isNaN(clock.lastMs) ? 0 : nowMs - clock.lastMs)
    clock.lastMs = nowMs
  })

  return () => {
    leave()
    loop.dispose()
    // Only close the reactor if a newer one has not opened in the meantime.
    if (store.getState().reactorId === data.meta.id) store.getState().load(null, {})
  }
}
