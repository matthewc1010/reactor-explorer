import { BufferGeometry } from 'three'
import { pipeWall } from './pipeGeometry'
import { Profile } from './profile'
import { join, pin, prism } from './solids'
import type { Getter } from './types'

/** A rounded or flat end. `depth` is inside, from the end of the straight wall to the middle. */
export type HeadSpec =
  | { readonly shape: 'dome'; readonly depth: number }
  | { readonly shape: 'flat'; readonly thickness: number }

export interface NozzleSpec {
  /** Radians around the y axis, as in `Cut`. On the edge of the cut, the nozzle is cut in half. */
  readonly angle: number
  readonly y: number
  /** Inside radius. */
  readonly radius: number
  /** How far it sticks out from the vessel wall. */
  readonly length: number
  /** Position on the heat scale, 0 to 1, of the coolant inside. */
  readonly getTemperature?: Getter
}

/**
 * Sizes of a vessel in metres. y = 0 is the bottom of the straight wall, so the bottom head is below
 * it. Keep the object the same between renders, because a new one builds the vessel again.
 */
export interface VesselSpec {
  readonly innerRadius: number
  readonly wall: number
  /** Thickness of the stainless lining. */
  readonly liner: number
  /** Height of the straight wall. */
  readonly height: number
  readonly bottom: HeadSpec
  /** Leave out for an open vessel. */
  readonly top?: HeadSpec
  /** A bolted joint below the top head. Leave out for a welded vessel. */
  readonly flange?: { readonly width: number; readonly height: number; readonly bolts: number }
  /** Heights of weld seams on the outside. */
  readonly welds?: readonly number[]
  readonly nozzles?: readonly NozzleSpec[]
  /** A round stand under the vessel, down to this height. */
  readonly skirt?: { readonly radius: number; readonly bottomY: number }
}

const DOWN = -Math.PI / 2
const UP = Math.PI / 2
/** Space between the two halves of a bolted joint. */
const JOINT = 0.012

/** Height where the top head starts to curve. */
function headStart({ height, flange }: VesselSpec): number {
  return flange ? height + JOINT + flange.height * 1.8 : height
}

/** The highest point of the closed vessel, outside. */
export function vesselTop(spec: VesselSpec): number {
  if (!spec.top) return spec.height
  return spec.top.shape === 'dome'
    ? headStart(spec) + spec.top.depth + spec.wall
    : spec.height + JOINT + spec.top.thickness
}

/** The lowest point of the vessel, outside. */
export function vesselBottom({ bottom, wall }: VesselSpec): number {
  return bottom.shape === 'dome' ? -(bottom.depth + wall) : -bottom.thickness
}

export function bodyProfile(spec: VesselSpec): Profile {
  const { innerRadius, wall, height, bottom, flange, welds = [] } = spec
  const outer = innerRadius + wall
  const lowest = vesselBottom(spec)
  const profile = new Profile(0, lowest)
  if (bottom.shape === 'dome') profile.dome(0, outer, -lowest, DOWN, 0)
  else profile.line(outer, lowest, 0.06)
  for (const y of welds) profile.weld(outer, y, 0.11)
  if (flange) {
    profile
      .line(outer, height - flange.height * 1.9, 0.08)
      .line(outer + flange.width, height - flange.height, 0.03)
      .line(outer + flange.width, height, 0.025)
  } else profile.line(outer, height, spec.top ? 0 : 0.03)
  profile.line(innerRadius, height, spec.top ? 0 : 0.03).line(innerRadius, 0)
  if (bottom.shape === 'dome') profile.dome(0, innerRadius, bottom.depth, 0, DOWN)
  else profile.line(0, 0)
  return profile.line(0, lowest)
}

export function bodyLinerProfile({ innerRadius, liner, height, bottom }: VesselSpec): Profile {
  const inside = innerRadius - liner
  if (bottom.shape === 'flat') {
    return new Profile(0, 0)
      .line(innerRadius, 0)
      .line(innerRadius, height)
      .line(inside, height)
      .line(inside, liner)
      .line(0, liner)
      .line(0, 0)
  }
  return new Profile(0, -bottom.depth)
    .dome(0, innerRadius, bottom.depth, DOWN, 0)
    .line(innerRadius, height)
    .line(inside, height)
    .line(inside, 0)
    .dome(0, inside, bottom.depth - liner, 0, DOWN)
    .line(0, -bottom.depth)
}

export function headProfile(spec: VesselSpec): Profile | null {
  const { innerRadius, wall, height, top, flange } = spec
  if (!top) return null
  const outer = innerRadius + wall
  const base = height + (flange ? JOINT : 0)
  const edge = outer + (flange?.width ?? 0)
  if (top.shape === 'flat') {
    const y = base + top.thickness
    return new Profile(0, base).line(edge, base, 0.025).line(edge, y, 0.06).line(0, y).line(0, base)
  }
  const start = headStart(spec)
  const profile = new Profile(innerRadius, base)
  if (flange) {
    profile
      .line(edge, base, 0.025)
      .line(edge, base + flange.height, 0.03)
      .line(outer, start, 0.08)
      .line(outer, start + 0.001)
  } else profile.line(outer, base).weld(outer, base + 0.08, 0.11)
  return profile
    .dome(start, outer, top.depth + wall, 0, UP)
    .line(0, start + top.depth)
    .dome(start, innerRadius, top.depth, UP, 0)
    .line(innerRadius, base)
}

export function headLinerProfile(spec: VesselSpec): Profile | null {
  const { innerRadius, liner, height, top, flange } = spec
  if (top?.shape !== 'dome') return null
  const inside = innerRadius - liner
  const start = headStart(spec)
  const base = height + (flange ? JOINT : 0)
  return new Profile(innerRadius, base)
    .line(innerRadius, start)
    .dome(start, innerRadius, top.depth, 0, UP)
    .line(0, start + top.depth - liner)
    .dome(start, inside, top.depth - liner, UP, 0)
    .line(inside, base)
    .line(innerRadius, base)
}

export function skirtProfile(spec: VesselSpec): Profile | null {
  if (!spec.skirt) return null
  const { radius, bottomY } = spec.skirt
  const thickness = Math.max(0.08, spec.wall * 0.45)
  const foot = thickness * 2.4
  // Reaches up into the vessel wall, where the two are welded together.
  const top = 0.35
  return Profile.ring([
    [radius + foot, bottomY, 0.02],
    [radius + foot, bottomY + thickness * 1.2, 0.02],
    [radius + thickness, bottomY + thickness * 1.2, 0.05],
    [radius + thickness, top - thickness, 0.03],
    [radius + thickness * 0.3, top],
    [radius, top],
    [radius, bottomY],
  ])
}

/**
 * Along the nozzle, `y` is the distance from the vessel axis. The body starts inside the curved wall.
 * A cut face starts at the outside of the wall, because the wall has its own cut face.
 */
export function nozzleProfile(
  { innerRadius, wall }: Pick<VesselSpec, 'innerRadius' | 'wall'>,
  { radius, length }: Pick<NozzleSpec, 'radius' | 'length'>,
  part: 'body' | 'face',
): Profile {
  const outerWall = innerRadius + wall
  const thickness = pipeWall(radius)
  const pipe = radius + thickness
  const flare = Math.min(radius * 0.55, length * 0.5)
  const end = outerWall + length
  const root = Math.sqrt(Math.max(0, outerWall ** 2 - (pipe + flare) ** 2)) - 0.03
  const straight = outerWall + length * 0.6
  // A smooth flare where the nozzle meets the wall, like a real forging.
  const outside = (y: number) => {
    const s = 1 - Math.min(1, Math.max(0, (y - root) / (straight - root)))
    return pipe + flare * s ** 2.4
  }
  const start = part === 'body' ? root : outerWall
  return new Profile(radius, start)
    .line(outside(start), start)
    .curve((t) => {
      const y = start + (straight - start) * t
      return [outside(y), y]
    }, 12)
    .line(pipe, end - 0.06, 0.004)
    .line(pipe - thickness * 0.35, end, 0.004)
    .line(radius, end)
    .line(radius, start)
}

export function nozzleLinerProfile(
  { innerRadius, wall, liner }: VesselSpec,
  { radius, length }: NozzleSpec,
): Profile {
  const start = Math.sqrt(Math.max(0, innerRadius ** 2 - radius ** 2)) - liner * 0.5
  const end = innerRadius + wall + length + 0.01
  const thin = Math.min(liner, radius * 0.12)
  return new Profile(radius, start)
    .line(radius, end)
    .line(radius - thin, end)
    .line(radius - thin, start)
    .line(radius, start)
}

/** One stud with its nut and washer. y = 0 is the joint. */
export function boltGeometry(flangeHeight: number, radius: number): BufferGeometry {
  const top = flangeHeight + JOINT
  const nut = (from: number, to: number) =>
    prism(6, [
      { apothem: radius, y: from },
      { apothem: radius * 1.75, y: from },
      { apothem: radius * 1.75, y: to - radius * 0.25 },
      { apothem: radius * 1.5, y: to },
      { apothem: 0, y: to },
    ])
  return join([
    pin([0, 0], radius, -flangeHeight * 1.12, top + radius * 4.4, 10),
    pin([0, 0], radius * 2.1, top, top + radius * 0.4, 14),
    nut(top + radius * 0.4, top + radius * 3),
  ])
}
