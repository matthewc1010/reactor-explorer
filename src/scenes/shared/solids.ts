import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  type ColorRepresentation,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Site } from './types'

/** Number of flat sides in plan: 4 is square, 6 is hexagonal, and 12 or more is drawn as round. */
export type Sides = number

/** Corners of an upright prism in plan. `apothem` is the distance from the middle to a flat side. */
export function prismCorners(sides: Sides, apothem: number): Site[] {
  const reach = apothem / Math.cos(Math.PI / sides)
  return Array.from({ length: sides }, (_, i): Site => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    return [Math.sin(angle) * reach, Math.cos(angle) * reach]
  })
}

interface Ring {
  readonly apothem: number
  readonly y: number
}

/**
 * Upright prism made by joining rings from first to last. Go up the outside, and then down the inside
 * for a tube. Each face is flat, except that round prisms are smooth.
 */
export function prism(sides: Sides, rings: readonly Ring[]): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  const smooth = sides >= 12
  for (let k = 0; k < rings.length - 1; k++) {
    const low = rings[k]!
    const high = rings[k + 1]!
    const run = high.apothem - low.apothem
    const rise = high.y - low.y
    const size = Math.hypot(run, rise) || 1
    const a = prismCorners(sides, low.apothem)
    const b = prismCorners(sides, high.apothem)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      const base = position.length / 3
      position.push(a[i]![0], low.y, a[i]![1], a[j]![0], low.y, a[j]![1])
      position.push(b[i]![0], high.y, b[i]![1], b[j]![0], high.y, b[j]![1])
      for (const turn of smooth
        ? [i + 0.5, i + 1.5, i + 0.5, i + 1.5]
        : [i + 1, i + 1, i + 1, i + 1]) {
        const angle = (turn / sides) * Math.PI * 2
        normal.push((Math.sin(angle) * rise) / size, -run / size, (Math.cos(angle) * rise) / size)
      }
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setIndex(index)
  return geometry
}

/** A solid prism with small bevels, so that its edges catch the light. */
export function block(
  sides: Sides,
  apothem: number,
  from: number,
  to: number,
  bevel = 0.006,
): BufferGeometry {
  return prism(sides, [
    { apothem: 0, y: from },
    { apothem: apothem - bevel, y: from },
    { apothem, y: from + bevel },
    { apothem, y: to - bevel },
    { apothem: apothem - bevel, y: to },
    { apothem: 0, y: to },
  ])
}

/** A prism with a hole down the middle. */
export function sleeve(
  sides: Sides,
  outer: number,
  inner: number,
  from: number,
  to: number,
): BufferGeometry {
  const bevel = Math.min(0.006, (outer - inner) / 3)
  return prism(sides, [
    { apothem: inner, y: from },
    { apothem: outer, y: from },
    { apothem: outer, y: to - bevel },
    { apothem: outer - bevel, y: to },
    { apothem: inner, y: to },
    { apothem: inner, y: from },
  ])
}

/** An upright rod or pin. Open ends save triangles where a fitting hides them. */
export function pin(
  [x, z]: Site,
  radius: number,
  from: number,
  to: number,
  segments: number,
  open = false,
): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, to - from, segments, 1, open)
  geometry.translate(x, (from + to) / 2, z)
  geometry.deleteAttribute('uv')
  return geometry
}

export function box(
  size: readonly [x: number, y: number, z: number],
  at: readonly [x: number, y: number, z: number],
  turn = 0,
): BufferGeometry {
  const geometry = new BoxGeometry(...size)
  geometry.rotateY(turn)
  geometry.translate(...at)
  geometry.deleteAttribute('uv')
  return geometry
}

/** Marks every vertex with one number, for shaders that draw several materials in one call. */
export function withKind(geometry: BufferGeometry, kind: number): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  geometry.setAttribute('aKind', new Float32BufferAttribute(new Float32Array(count).fill(kind), 1))
  return geometry
}

/** Paints every vertex one colour, for materials with `vertexColors`. */
export function withColour(geometry: BufferGeometry, colour: ColorRepresentation): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  const { r, g, b } = new Color(colour)
  const data = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) data.set([r, g, b], i * 3)
  geometry.setAttribute('color', new Float32BufferAttribute(data, 3))
  return geometry
}

/** Joins pieces into one geometry, and frees the pieces. */
export function join(pieces: readonly BufferGeometry[]): BufferGeometry {
  const joined = mergeGeometries([...pieces])
  for (const piece of pieces) piece.dispose()
  return joined
}
