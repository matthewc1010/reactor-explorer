import type { Site } from './types'

/**
 * The wedge removed from a round part so that the inside is visible. Angles are in radians around the
 * y axis: 0 is +z, and a quarter turn is +x. Every part in one scene should share one cut.
 */
export interface Cut {
  /** The middle of the removed wedge. */
  readonly centre: number
  /** The size of the removed wedge. 0 removes nothing. Must be less than a full turn. */
  readonly sweep: number
}

export const NO_CUT: Cut = { centre: 0, sweep: 0 }

/** Two flat faces bound the wedge. Both normals point into the open space. */
export interface CutFaces {
  readonly from: number
  readonly to: number
  readonly fromNormal: Site
  readonly toNormal: Site
  /** 0: no cut. 1: in the wedge when in front of both faces. 2: when in front of either face. */
  readonly mode: 0 | 1 | 2
}

export function cutFaces({ centre, sweep }: Cut): CutFaces {
  const from = centre - sweep / 2
  const to = centre + sweep / 2
  return {
    from,
    to,
    fromNormal: [Math.cos(from), -Math.sin(from)],
    toNormal: [-Math.cos(to), Math.sin(to)],
    mode: sweep <= 0 ? 0 : sweep <= Math.PI + 1e-6 ? 1 : 2,
  }
}

/** How far a point is inside the removed wedge, in metres. Negative in the part that stays. */
export function cutDepth(faces: CutFaces, x: number, z: number): number {
  if (faces.mode === 0) return -Infinity
  const a = faces.fromNormal[0] * x + faces.fromNormal[1] * z
  const b = faces.toNormal[0] * x + faces.toNormal[1] * z
  return faces.mode === 1 ? Math.min(a, b) : Math.max(a, b)
}

/** Keeps the sites that stand in the part that stays, or exactly on a cut face. */
export function keepOutsideCut(sites: readonly Site[], cut: Cut): Site[] {
  const faces = cutFaces(cut)
  return sites.filter(([x, z]) => cutDepth(faces, x, z) < 1e-4)
}

export type Slice = 'whole' | 'sliced' | 'removed'

/**
 * What the cut does to a part that stands at `site`, given the corners of its outline. `behind` moves
 * the cut that much further into the part that stays.
 */
export function sliceAt(cut: Cut, site: Site, corners: readonly Site[], behind = 0): Slice {
  const faces = cutFaces(cut)
  const limit = 1e-4 - behind
  let inside = 0
  for (const [x, z] of corners) {
    if (cutDepth(faces, site[0] + x, site[1] + z) > limit) inside++
  }
  const middleIsInside = cutDepth(faces, site[0], site[1]) > limit
  if (inside === 0 && !middleIsInside) return 'whole'
  return inside === corners.length && middleIsInside ? 'removed' : 'sliced'
}

/** GLSL version of `cutDepth`. `uCutNormals` holds both normals and `uCutMode` the mode. */
export const CUT_GLSL = /* glsl */ `
uniform vec4 uCutNormals;
uniform int uCutMode;
float cutDepth(vec2 p) {
  if (uCutMode == 0) return -1e6;
  float a = dot(uCutNormals.xy, p);
  float b = dot(uCutNormals.zw, p);
  return uCutMode == 1 ? min(a, b) : max(a, b);
}
`
