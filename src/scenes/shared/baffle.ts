import type { BufferGeometry } from 'three'
import { box, join } from './solids'
import type { Site } from './types'

/** The four sides of a square place: x and z steps to the next place. */
const SIDES: readonly Site[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

/**
 * The outer edges of a core of square places, as the middle of each edge and the side it faces. An
 * edge is outer when no place stands beyond it.
 */
export function outerEdges(
  sites: readonly Site[],
  pitch: number,
): { readonly at: Site; readonly out: Site }[] {
  const key = (x: number, z: number) => `${Math.round(x / pitch)},${Math.round(z / pitch)}`
  const taken = new Set(sites.map(([x, z]) => key(x, z)))
  return sites.flatMap(([x, z]) =>
    SIDES.filter(([dx, dz]) => !taken.has(key(x + dx * pitch, z + dz * pitch))).map(([dx, dz]) => ({
      at: [x + (dx * pitch) / 2, z + (dz * pitch) / 2] as Site,
      out: [dx, dz] as Site,
    })),
  )
}

/**
 * Upright plates that follow the stepped outline of a square core, so that the coolant has to pass
 * through the fuel. `y = 0` is the bottom of the plates.
 */
export function baffleGeometry(
  sites: readonly Site[],
  pitch: number,
  height: number,
  thickness: number,
): BufferGeometry {
  return join(
    outerEdges(sites, pitch).map(({ at: [x, z], out: [dx, dz] }) => {
      const across = pitch + thickness
      const size: [number, number, number] =
        dx !== 0 ? [thickness, height, across] : [across, height, thickness]
      return box(size, [x + (dx * thickness) / 2, height / 2, z + (dz * thickness) / 2])
    }),
  )
}
