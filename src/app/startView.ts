import type { SimulationStoreApi } from '../store/simulation'

/**
 * The layout's breakpoint. Below it, the page is the phone layout with the controls in a bottom sheet
 * (`src/ui/ReactorLayout.module.css`, `@media (min-width: 64rem)`).
 */
export const DESKTOP_QUERY = '(min-width: 64rem)'

/**
 * Phones start in low graphics, because a full PWR scene is close to their render budget. This runs
 * once, when the site starts, and never again, so the user can turn low graphics off.
 */
export function applyStartView(store: SimulationStoreApi, isDesktop: boolean): void {
  if (!isDesktop) store.getState().setView({ lowGraphics: true })
}

/** Reads the screen size, when there is a screen to read. Server rendering and tests have none. */
export function isDesktopScreen(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? true
    : window.matchMedia(DESKTOP_QUERY).matches
}
