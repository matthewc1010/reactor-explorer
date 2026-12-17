import { Color } from 'three'
import { COOLANT_THEMES } from '../../data/theme'
import type { CoolantId } from '../../data/types'

/**
 * Colour of the light from the core, in linear light. It is deeper than the theme colour, because
 * bright light turns paler when it is shown on a screen.
 */
export function createGlowColour(coolant: CoolantId): Color {
  const { r, g, b } = new Color(COOLANT_THEMES[coolant].glow)
  return new Color(r ** 1.15, g ** 1.15, b ** 1.15)
}
