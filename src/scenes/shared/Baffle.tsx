import { useMemo } from 'react'
import { DoubleSide, Vector4 } from 'three'
import { baffleGeometry } from './baffle'
import { CUT_GLSL, cutFaces, type Cut } from './cut'
import { markCutForHits } from './hits'
import { useStage } from './palette'
import { patchMaterial } from './patchMaterial'
import type { Site } from './types'
import { useDispose } from './useDispose'

interface BaffleProps {
  /** Places of the square fuel assemblies. Keep the array the same between renders. */
  readonly sites: readonly Site[]
  readonly pitch: number
  /** Bottom and height of the plates. */
  readonly y: number
  readonly height: number
  readonly thickness?: number
  readonly cut: Cut
}

/** Thin steel plates that hug the stepped edge of a square core. One draw call, opened by the cut. */
export function Baffle({ sites, pitch, y, height, thickness = 0.022, cut }: BaffleProps) {
  const { palette } = useStage()
  const geometry = useMemo(
    () => baffleGeometry(sites, pitch, height, thickness),
    [sites, pitch, height, thickness],
  )
  const material = useMemo(() => {
    const faces = cutFaces(cut)
    // The shared metal has surface textures, which need UVs that these plates do not have.
    const metal = patchMaterial(
      palette.create('internal', { roughnessMap: null, roughness: 0.5, side: DoubleSide }),
      'inside',
      {
        key: 'baffle',
        uniforms: {
          uCutNormals: { value: new Vector4(...faces.fromNormal, ...faces.toNormal) },
          uCutMode: { value: faces.mode },
        },
        fragmentHead: CUT_GLSL,
        fragmentStart: 'if (cutDepth(vPlace.xz) > 0.0) discard;',
      },
    )
    return markCutForHits(metal, faces, 0)
  }, [palette, cut])
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} position-y={y} receiveShadow />
}
