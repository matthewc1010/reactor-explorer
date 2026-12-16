import { Vector4, type IUniform } from 'three'
import type { Site } from './types'

/** A round hole through a wall, pointing straight out from the axis. */
export interface Bore {
  /** Radians around the y axis, as in `Cut`. */
  readonly angle: number
  readonly y: number
  readonly radius: number
}

const MAX_BORES = 12

/** Shader code that opens holes in a wall, for `fragmentStart` in `patchMaterial`. */
export function boreShader(bores: readonly Bore[]) {
  if (bores.length > MAX_BORES) throw new Error(`A wall can have at most ${MAX_BORES} openings`)
  const value = Array.from({ length: MAX_BORES }, (_, i) => {
    const bore = bores[i]
    return bore
      ? new Vector4(Math.sin(bore.angle), Math.cos(bore.angle), bore.y, bore.radius)
      : new Vector4(0, 0, 0, 0)
  })
  const uniforms: Record<string, IUniform> = { uBores: { value } }
  return {
    uniforms,
    fragmentHead: `uniform vec4 uBores[${MAX_BORES}];`,
    fragmentStart: /* glsl */ `
      for (int i = 0; i < ${MAX_BORES}; i++) {
        vec4 bore = uBores[i];
        if (bore.w <= 0.0 || dot(bore.xy, vPlace.xz) <= 0.0) continue;
        float across = bore.x * vPlace.z - bore.y * vPlace.x;
        if (length(vec2(across, vPlace.y - bore.z)) < bore.w) discard;
      }`,
  }
}

/** Holes that go straight down through a plate, on a repeating grid. */
export interface HolePattern {
  readonly grid: 'square' | 'hex'
  readonly pitch: number
  readonly radius: number
  /** No holes further out than this. */
  readonly within: number
}

export function holeShader({ grid, pitch, radius, within }: HolePattern) {
  const uniforms: Record<string, IUniform> = {
    uHoles: { value: new Vector4(pitch, radius, within, grid === 'hex' ? 1 : 0) },
  }
  return {
    uniforms,
    fragmentHead: /* glsl */ `
      uniform vec4 uHoles;
      float holeDistance(vec2 p) {
        if (uHoles.w < 0.5) return length(p - uHoles.x * floor(p / uHoles.x + 0.5));
        vec2 cell = uHoles.x * vec2(1.7320508, 1.0);
        vec2 a = p - cell * floor(p / cell + 0.5);
        vec2 q = p - cell * 0.5;
        vec2 b = q - cell * floor(q / cell + 0.5);
        return min(length(a), length(b));
      }`,
    fragmentStart: /* glsl */ `
      if (length(vPlace.xz) < uHoles.z && holeDistance(vPlace.xz) < uHoles.y) discard;`,
  }
}

/** A point on a round wall, for parts that hang from it. */
export function siteAt(angle: number, radius: number): Site {
  return [Math.sin(angle) * radius, Math.cos(angle) * radius]
}
