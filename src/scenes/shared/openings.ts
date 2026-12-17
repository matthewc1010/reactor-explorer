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

/**
 * A larger hole through a plate, for a part that passes through it. Round with radius `reach`, or a
 * cross shaped slot when `width` is given: two arms of half length `reach` and half width `width`.
 */
export interface PlateOpening {
  readonly site: Site
  readonly reach: number
  readonly width?: number
}

const MAX_OPENINGS = 32

export function holeShader(
  { grid, pitch, radius, within }: HolePattern,
  openings: readonly PlateOpening[] = [],
) {
  if (openings.length > MAX_OPENINGS) {
    throw new Error(`A plate can have at most ${MAX_OPENINGS} large openings`)
  }
  const extra = Array.from({ length: MAX_OPENINGS }, (_, i) => {
    const opening = openings[i]
    return opening
      ? new Vector4(opening.site[0], opening.site[1], opening.reach, opening.width ?? 0)
      : new Vector4(0, 0, 0, 0)
  })
  const uniforms: Record<string, IUniform> = {
    uHoles: { value: new Vector4(pitch, radius, within, grid === 'hex' ? 1 : 0) },
    uOpenings: { value: extra },
  }
  return {
    uniforms,
    fragmentHead: /* glsl */ `
      uniform vec4 uHoles;
      uniform vec4 uOpenings[${MAX_OPENINGS}];
      float holeDistance(vec2 p) {
        if (uHoles.w < 0.5) return length(p - uHoles.x * floor(p / uHoles.x + 0.5));
        vec2 cell = uHoles.x * vec2(1.7320508, 1.0);
        vec2 a = p - cell * floor(p / cell + 0.5);
        vec2 q = p - cell * 0.5;
        vec2 b = q - cell * floor(q / cell + 0.5);
        return min(length(a), length(b));
      }
      bool inOpening(vec2 p) {
        for (int i = 0; i < ${MAX_OPENINGS}; i++) {
          vec4 o = uOpenings[i];
          if (o.z <= 0.0) continue;
          vec2 d = abs(p - o.xy);
          if (o.w <= 0.0 ? length(d) < o.z : max(d.x, d.y) < o.z && min(d.x, d.y) < o.w) {
            return true;
          }
        }
        return false;
      }`,
    fragmentStart: /* glsl */ `
      if (length(vPlace.xz) < uHoles.z && holeDistance(vPlace.xz) < uHoles.y) discard;
      if (inOpening(vPlace.xz)) discard;`,
  }
}

/** True when the point lies in the opening, as the shader decides it. */
export function insideOpening({ site, reach, width }: PlateOpening, [x, z]: Site): boolean {
  const dx = Math.abs(x - site[0])
  const dz = Math.abs(z - site[1])
  if (width === undefined || width <= 0) return Math.hypot(dx, dz) < reach
  return Math.max(dx, dz) < reach && Math.min(dx, dz) < width
}

/** A point on a round wall, for parts that hang from it. */
export function siteAt(angle: number, radius: number): Site {
  return [Math.sin(angle) * radius, Math.cos(angle) * radius]
}
