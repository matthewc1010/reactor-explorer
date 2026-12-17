import { useLayoutEffect } from 'react'
import type { ReactorData } from '../data/types'
import { useSimulation } from '../store/simulation'
import { startSimulation } from './startSimulation'

/**
 * Runs the simulation for one reactor while the component is on the page. A new reactor starts a clean
 * simulation and stops the old one. With no data, nothing runs.
 *
 * It starts in a layout effect, so the first snapshot is in the store before the first paint.
 */
export function useSimulationLoop(data: ReactorData | undefined): void {
  useLayoutEffect(() => (data ? startSimulation(useSimulation, data) : undefined), [data])
}
