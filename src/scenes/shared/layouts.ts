import type { Site } from './types'

/** Places on a square grid that fit inside a circle. Odd `across` puts one at the centre. */
export function squareSites(across: number, pitch: number, radius: number): Site[] {
  const sites: Site[] = []
  const middle = (across - 1) / 2
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < across; j++) {
      const x = (i - middle) * pitch
      const z = (j - middle) * pitch
      if (Math.hypot(x, z) <= radius) sites.push([x, z])
    }
  }
  return sites
}

/**
 * Places on a square grid, given the length of each row from back to front. Each row is centred, so
 * rows of the same oddness line up. Real square cores are listed like this, for example 7, 11, 13 and
 * so on for a large PWR.
 */
export function rowSites(rows: readonly number[], pitch: number): Site[] {
  const middle = (rows.length - 1) / 2
  return rows.flatMap((count, j) =>
    Array.from({ length: count }, (_, i): Site => [
      (i - (count - 1) / 2) * pitch,
      (j - middle) * pitch,
    ]),
  )
}

/**
 * Places on a triangular grid: one at the centre, then `rings` rings of 6, 12, 18 and so on. Leave out
 * `radius` to keep the whole hexagon. Flat sides of hexagonal parts face along z.
 */
export function hexSites(rings: number, pitch: number, radius = Infinity): Site[] {
  const sites: Site[] = []
  for (let q = -rings; q <= rings; q++) {
    for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, rings - q); r++) {
      const x = pitch * (Math.sqrt(3) / 2) * q
      const z = pitch * (r + q / 2)
      if (Math.hypot(x, z) <= radius) sites.push([x, z])
    }
  }
  return sites
}

/** Evenly spaced places on circles, such as the fuel pins in a round bundle. */
export function ringSites(rings: readonly { count: number; radius: number }[]): Site[] {
  return rings.flatMap(({ count, radius }) =>
    Array.from({ length: count }, (_, i): Site => {
      const angle = (i / count) * Math.PI * 2
      return [Math.sin(angle) * radius, Math.cos(angle) * radius]
    }),
  )
}

/** Every `step`th place on a square grid, for control rods that serve only some assemblies. */
export function everyNth(sites: readonly Site[], pitch: number, step: number): Site[] {
  return sites.filter(([x, z]) => {
    const i = Math.round(x / pitch)
    const j = Math.round(z / pitch)
    return i % step === 0 && j % step === 0
  })
}

/** The places in `sites` that are not also in `taken`, such as fuel places left free for rods. */
export function withoutSites(sites: readonly Site[], taken: readonly Site[]): Site[] {
  return sites.filter(([x, z]) => !taken.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1e-4))
}
