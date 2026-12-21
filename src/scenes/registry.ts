import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { ReactorId } from '../data/types'

/**
 * A reactor's 3D scene. It fills its parent. It reads the simulation and the view settings
 * (`lowGraphics`, `showLabels`) from the store itself, so it takes no props.
 */
export type ReactorScene = LazyExoticComponent<ComponentType>

/**
 * One lazily loaded scene per reactor, added as each scene is built (the PWR in step 2.2).
 * Owned by the scene-builder.
 */
const scenes: Partial<Record<ReactorId, ReactorScene>> = {
  pwr: lazy(async () => ({ default: (await import('./pwr/PwrScene')).PwrScene })),
}

/** The reactor's scene, or null when it has none yet. The page then shows its placeholder. */
export function getReactorScene(id: ReactorId): ReactorScene | null {
  return scenes[id] ?? null
}
