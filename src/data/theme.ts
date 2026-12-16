import type { CoolantId } from './types'

/** Colours shared by the UI and the 3D scenes. Other UI colours live in the design system. */

export interface CoolantTheme {
  /** Accent for the UI, readable on the dark background. */
  readonly accent: string
  /** Coolant in pipes and particles. */
  readonly flow: string
  /** Light from the core. */
  readonly glow: string
}

export const COOLANT_THEMES: Readonly<Record<CoolantId, CoolantTheme>> = {
  'light-water': { accent: '#5cc8ff', flow: '#3aa7ea', glow: '#38b6ff' },
  'heavy-water': { accent: '#7aa2ff', flow: '#3f66d9', glow: '#2f5bff' },
  co2: { accent: '#d5e3ea', flow: '#dfeaf0', glow: '#ffb27a' },
  helium: { accent: '#e6e3f2', flow: '#f1effa', glow: '#ff9a5c' },
  sodium: { accent: '#ffb454', flow: '#f0a03c', glow: '#ff9d2e' },
  lead: { accent: '#b4bdc7', flow: '#8e979f', glow: '#ff8a4c' },
  'molten-salt': { accent: '#c4d95a', flow: '#b3cc3f', glow: '#d3e84e' },
  'heat-pipe': { accent: '#ff9b73', flow: '#f08a5d', glow: '#ff7a3d' },
}

export type Rgb = readonly [red: number, green: number, blue: number]

/** From cool to hot. Positions and colours run from 0 to 1. */
const HEAT_STOPS: readonly (readonly [position: number, colour: Rgb])[] = [
  [0, [0.13, 0.27, 0.55]],
  [0.25, [0.16, 0.55, 0.66]],
  [0.5, [0.93, 0.76, 0.35]],
  [0.75, [0.93, 0.42, 0.17]],
  [1, [1, 0.92, 0.82]],
]

/**
 * Heat colour for a position from 0 (cool) to 1 (hot), in sRGB. Values outside the range are clamped.
 * Writes to `out`, so it is safe to call every frame.
 */
export function heatColour(position: number, out: [number, number, number]): void {
  const t = Math.min(1, Math.max(0, position))
  for (let i = 1; i < HEAT_STOPS.length; i++) {
    const [end, to] = HEAT_STOPS[i]!
    if (t > end) continue
    const [start, from] = HEAT_STOPS[i - 1]!
    const mix = (t - start) / (end - start)
    out[0] = from[0] + (to[0] - from[0]) * mix
    out[1] = from[1] + (to[1] - from[1]) * mix
    out[2] = from[2] + (to[2] - from[2]) * mix
    return
  }
}
