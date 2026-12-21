import type { BufferGeometry } from 'three'
import { hexSites, ringSites, squareSites } from './layouts'
import {
  block,
  join,
  pin,
  prism,
  prismCorners,
  sleeve,
  withColour,
  withKind,
  type Sides,
} from './solids'
import type { Site } from './types'

export type FuelShape = 'square' | 'hex' | 'round'

/**
 * One fuel assembly, in metres. y = 0 is the bottom of the fuel pins. Real assemblies have hundreds of
 * thin pins. Use fewer and thicker ones, so that each one can be seen.
 */
export interface FuelSpec {
  readonly shape: FuelShape
  /** Across the flat sides. */
  readonly width: number
  readonly height: number
  /** Pins along the widest row. Use an odd number, so that a row lies on the cut. */
  readonly pinsAcross: number
  readonly pinRadius: number
  /** Grids that hold the pins apart. */
  readonly spacers: number
  /** A closed metal box or tube around the pins, as in BWR and fast reactor fuel. */
  readonly wrapper?: boolean
  /** Height of the end fittings. Short fittings suit fuel that is stacked. */
  readonly fitting?: number
  /** Sides of each pin that the cut opens. Fewer sides save triangles in a large core. */
  readonly pinSegments?: number
}

/** Numbers that tell the fuel shader what it is drawing. */
export const KIND = { pin: 0, steel: 1, wrapper: 2, light: 3 } as const

const SIDES: Record<FuelShape, Sides> = { square: 4, hex: 6, round: 24 }

/** Outline of the assembly in plan. */
export function fuelCorners({ shape, width }: FuelSpec): Site[] {
  return prismCorners(shape === 'round' ? 8 : SIDES[shape], width / 2)
}

function pinPitch({ shape, width, pinsAcross, pinRadius }: FuelSpec): number {
  const rings = (pinsAcross - 1) / 2
  const inside = (width / 2) * 0.93 - pinRadius
  if (shape === 'hex') return inside / (rings * (Math.sqrt(3) / 2))
  return inside / rings
}

function pinSites(spec: FuelSpec): Site[] {
  const pitch = pinPitch(spec)
  const rings = (spec.pinsAcross - 1) / 2
  if (spec.shape === 'square') return squareSites(spec.pinsAcross, pitch, Infinity)
  // A hexagon of pins has its corners where the assembly has its flat sides, so turn it.
  if (spec.shape === 'hex') return hexSites(rings, pitch).map(([x, z]): Site => [z, x])
  return ringSites(
    Array.from({ length: rings + 1 }, (_, i) => ({
      count: i === 0 ? 1 : i * 6,
      radius: i * pitch,
    })),
  )
}

/** Places inside one assembly that have a guide tube instead of fuel, for control rods to slide in. */
export function guideSites(spec: FuelSpec): Site[] {
  const pitch = pinPitch(spec)
  const rings = (spec.pinsAcross - 1) / 2
  const step = Math.max(1, Math.round(rings * 0.65))
  if (spec.shape === 'round') return [[0, 0]]
  if (spec.shape === 'hex') return hexSites(1, pitch * step).map(([x, z]): Site => [z, x])
  return squareSites(3, pitch * step, Infinity)
}

const same = ([ax, az]: Site, [bx, bz]: Site) => Math.hypot(ax - bx, az - bz) < 1e-4

/**
 * `whole` has only the pins that show from outside, around a middle that gives off light. `sliced` has
 * every pin, because the cut opens it up. `ends` has only the fittings at the top and bottom, and
 * `tops` only the top fitting, for a core whose sides and bottom are hidden.
 */
export type FuelDetail = 'whole' | 'sliced' | 'ends' | 'tops'

/**
 * One assembly, with as much detail as can be seen. Pins on the side that `facing` points to, in
 * radians, are drawn first, which lets the graphics card skip the pins hidden behind them.
 */
export function fuelGeometry(spec: FuelSpec, detail: FuelDetail, facing = 0): BufferGeometry {
  const {
    width,
    height,
    pinRadius,
    spacers,
    wrapper = false,
    fitting = 0.22,
    pinSegments = 12,
  } = spec
  const sides = SIDES[spec.shape]
  const half = width / 2
  const pieces: BufferGeometry[] = []
  const steel = (geometry: BufferGeometry) => pieces.push(withKind(geometry, KIND.steel))

  const nearness = ([x, z]: Site) => x * Math.sin(facing) + z * Math.cos(facing)
  const all = pinSites(spec).sort((a, b) => nearness(b) - nearness(a))
  const guides = guideSites(spec)
  const isGuide = (site: Site) => guides.some((guide) => same(guide, site))
  if (detail === 'sliced') {
    for (const site of all) {
      if (isGuide(site)) steel(pin(site, pinRadius * 1.15, 0, height, pinSegments, true))
      else pieces.push(withKind(pin(site, pinRadius, 0, height, pinSegments, true), KIND.pin))
    }
  } else if (detail === 'whole' && !wrapper) {
    const pitch = pinPitch(spec)
    const isOuter = ([x, z]: Site) => {
      if (spec.shape === 'round') return Math.hypot(x, z) > half * 0.93 - pinRadius - pitch * 0.5
      // Distance to the nearest flat side.
      const reach = Math.max(
        ...Array.from({ length: sides }, (_, i) => {
          const angle = (i / sides) * Math.PI * 2
          return x * Math.sin(angle) + z * Math.cos(angle)
        }),
      )
      return reach > half * 0.93 - pinRadius - pitch * 0.4
    }
    for (const site of all.filter(isOuter)) {
      pieces.push(withKind(pin(site, pinRadius, 0, height, 8, true), KIND.pin))
    }
    const inside = half * 0.93 - pinRadius * 1.6
    pieces.push(
      withKind(
        prism(sides, [
          { apothem: inside, y: 0 },
          { apothem: inside, y: height },
        ]),
        KIND.light,
      ),
    )
  }

  const isEnds = detail === 'ends' || detail === 'tops'
  if (wrapper && !isEnds) {
    const inner = half - Math.max(0.006, width * 0.025)
    pieces.push(
      withKind(sleeve(sides, half, inner, -fitting * 0.3, height + fitting * 0.5), KIND.wrapper),
    )
  }
  const reach = wrapper ? half * 0.93 : half
  for (let i = 0; i < spacers && !isEnds; i++) {
    const y = (height * (i + 0.5)) / spacers
    const size = Math.min(0.05, height / spacers / 5)
    if (detail === 'sliced' || !wrapper) {
      steel(block(sides, reach, y - size / 2, y + size / 2, 0.004))
    }
  }

  // Bottom: a plate on a tapered foot. Top: a plate, then an open collar for lifting.
  if (detail !== 'tops') {
    steel(block(sides, reach, -fitting * 0.28, 0))
    steel(
      prism(sides, [
        { apothem: 0, y: -fitting },
        { apothem: half * 0.5, y: -fitting },
        { apothem: half * 0.6, y: -fitting * 0.75 },
        { apothem: half * 0.94, y: -fitting * 0.28 },
      ]),
    )
  }
  steel(block(sides, reach, height, height + fitting * 0.22))
  if (!wrapper) {
    steel(sleeve(sides, half * 0.94, half * 0.76, height + fitting * 0.22, height + fitting))
  } else {
    steel(sleeve(16, half * 0.5, half * 0.36, height + fitting * 0.22, height + fitting * 1.1))
  }
  return join(pieces)
}

/**
 * An empty duct the size of one assembly, for a control rod that has a place of its own in the core.
 * y = 0 is the bottom of the fuel pins, as for the fuel. Painted by vertex.
 */
export function channelGeometry(spec: FuelSpec): BufferGeometry {
  const { width, fitting = 0.22 } = spec
  const sides = SIDES[spec.shape]
  const half = width / 2
  const wall = Math.max(0.006, width * 0.025)
  const top = channelTop(spec)
  const duct = '#9aa5b1'
  const fittings = '#c3cbd3'
  return join([
    withColour(sleeve(sides, half, half - wall, -fitting * 0.3, top), duct),
    // A collar that stiffens the open top, and a floor the rod comes to rest on.
    withColour(sleeve(sides, half, half - wall * 2.5, top - fitting * 0.2, top), fittings),
    withColour(block(sides, half * 0.93, -fitting * 0.28, 0), fittings),
    withColour(
      prism(sides, [
        { apothem: 0, y: -fitting },
        { apothem: half * 0.5, y: -fitting },
        { apothem: half * 0.6, y: -fitting * 0.75 },
        { apothem: half * 0.94, y: -fitting * 0.28 },
      ]),
      fittings,
    ),
  ])
}

/** Top of a channel made by `channelGeometry`, above the bottom of the fuel. */
export function channelTop({ height, fitting = 0.22 }: FuelSpec): number {
  return height + fitting * 0.5
}
