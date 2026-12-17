import type { MeshStandardMaterialParameters } from 'three'
import type { MetalName, Palette } from './palette'
import { patchMaterial, type ShaderPatch } from './patchMaterial'

/** A pair of metals for a `Shell` that has holes: one for the surface and one for the cut faces. */
export function createShellMetals(
  palette: Palette,
  name: MetalName,
  patch: ShaderPatch,
  overrides?: MeshStandardMaterialParameters,
) {
  const surface = patchMaterial(
    palette.create(name, overrides),
    name === 'internal' ? 'inside' : 'outside',
    patch,
  )
  const section = patchMaterial(palette.create('section'), 'outside', patch)
  return {
    surface,
    section,
    dispose() {
      surface.dispose()
      section.dispose()
    },
  }
}
