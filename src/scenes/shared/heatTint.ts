import { Color } from 'three'
import { setHeatColour } from './heat'
import type { ShaderPatch } from './patchMaterial'

/** Tints a metal with the heat scale. `strength` is how much of the metal's own colour it covers. */
export function createHeatTint(strength: number, light: number) {
  const colour = new Color()
  const shade = { value: new Color(0, 0, 0) }
  const amount = { value: 0 }
  return {
    uniforms: { uHeatTint: shade, uHeatAmount: amount },
    fragmentHead: 'uniform vec3 uHeatTint; uniform float uHeatAmount;',
    colour: `diffuseColor.rgb = mix(diffuseColor.rgb, uHeatTint, uHeatAmount * ${strength.toFixed(3)});`,
    emissive: `totalEmissiveRadiance += uHeatTint * uHeatAmount * ${light.toFixed(3)};`,
    /** `position` is on the heat scale, 0 to 1. Safe to call every frame. */
    update(position: number) {
      shade.value.copy(setHeatColour(colour, position))
      amount.value = 1
    },
  } satisfies Omit<ShaderPatch, 'key'> & { update(position: number): void }
}
