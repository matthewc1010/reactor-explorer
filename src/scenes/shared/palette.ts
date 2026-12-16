import { createContext, useContext } from 'react'
import {
  Color,
  MeshStandardMaterial,
  type Texture,
  type MeshStandardMaterialParameters,
} from 'three'
import { patchMaterial, type Place } from './patchMaterial'
import { createHeatRamp } from './heat'
import { createFlowTexture, createForgedTexture, createMachinedTexture } from './textures'

export type MetalName =
  /** Dark painted steel, for the outside of vessels and machines. */
  | 'shell'
  /** Bright machined steel, for cut faces. */
  | 'section'
  /** Stainless steel inside a vessel. Kept dim so that light from the core stands out. */
  | 'internal'
  /** Polished steel, for shafts and bolts. */
  | 'polished'
  /** Nearly black steel, for rod drives and fittings. */
  | 'dark'

/**
 * The shared metals. One set belongs to one `Stage`. Use `material` for plain parts and `create` for a
 * part that patches its own copy. Dispose of copies, not of shared materials.
 */
export interface Palette {
  readonly material: Readonly<Record<MetalName, MeshStandardMaterial>>
  /** The heat scale, for shaders. */
  readonly heatRamp: Texture
  /** Noise for moving coolant. */
  readonly flowNoise: Texture
  create(name: MetalName, overrides?: MeshStandardMaterialParameters): MeshStandardMaterial
  dispose(): void
}

export function createPalette(): Palette {
  const forged = createForgedTexture()
  const machined = createMachinedTexture()
  const heatRamp = createHeatRamp()
  const flowNoise = createFlowTexture()
  const looks: Record<MetalName, MeshStandardMaterialParameters> = {
    shell: {
      color: new Color('#5a6675'),
      metalness: 0.42,
      roughness: 0.6,
      roughnessMap: forged,
      bumpMap: forged,
      bumpScale: 0.35,
      envMapIntensity: 1.5,
    },
    section: {
      color: new Color('#c3cbd3'),
      metalness: 0.45,
      roughness: 0.52,
      roughnessMap: machined,
      envMapIntensity: 0.8,
    },
    internal: {
      color: new Color('#6f7a86'),
      metalness: 0.6,
      roughness: 0.68,
      roughnessMap: machined,
      envMapIntensity: 0.35,
    },
    polished: {
      color: new Color('#b9c2cb'),
      metalness: 0.95,
      roughness: 0.28,
      envMapIntensity: 1,
    },
    dark: {
      color: new Color('#262d37'),
      metalness: 0.7,
      roughness: 0.48,
      envMapIntensity: 1.1,
    },
  }
  const place = (name: MetalName): Place => (name === 'internal' ? 'inside' : 'outside')
  const create = (name: MetalName, overrides?: MeshStandardMaterialParameters) =>
    patchMaterial(new MeshStandardMaterial({ ...looks[name], ...overrides }), place(name))
  const material: Record<MetalName, MeshStandardMaterial> = {
    shell: create('shell'),
    section: create('section'),
    internal: create('internal'),
    polished: create('polished'),
    dark: create('dark'),
  }
  return {
    material,
    heatRamp,
    flowNoise,
    create,
    dispose() {
      forged.dispose()
      machined.dispose()
      heatRamp.dispose()
      flowNoise.dispose()
      for (const each of Object.values(material)) each.dispose()
    },
  }
}

export interface StageSettings {
  readonly palette: Palette
  /** Fewer effects and cheaper parts, for slow machines. */
  readonly lowGraphics: boolean
  /** The visitor asked for less movement. Parts must not shimmer, drift or sway. */
  readonly reducedMotion: boolean
}

export const StageContext = createContext<StageSettings | null>(null)

/** Settings of the `Stage` around this part. */
export function useStage(): StageSettings {
  const stage = useContext(StageContext)
  if (!stage) throw new Error('3D parts must be inside a Stage')
  return stage
}
