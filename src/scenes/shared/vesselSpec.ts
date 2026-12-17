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
/** The body flange meets the wall this many flange heights below the joint. */
const FLANGE_ROOT = 1.9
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

/** Height of an ellipse with half widths `radius` and `depth`, at distance `r` from its middle. */
function ellipseAt(radius: number, depth: number, r: number): number {
  const s = Math.min(1, Math.abs(r) / radius)
  return depth * Math.sqrt(1 - s * s)
}

/** Height of the inside of the bottom head, lining included, at distance `r` from the axis. */
export function insideBottomAt({ innerRadius, liner, bottom }: VesselSpec, r: number): number {
  if (bottom.shape === 'flat') return liner
  return -ellipseAt(innerRadius - liner, bottom.depth - liner, r)
}

/** Height of the outside of the bottom head at distance `r` from the axis. */
export function outsideBottomAt({ innerRadius, wall, bottom }: VesselSpec, r: number): number {
  if (bottom.shape === 'flat') return -bottom.thickness
  return -ellipseAt(innerRadius + wall, bottom.depth + wall, r)
}

/** Height of the inside of the top head, lining included, at distance `r`. Infinity when open. */
export function insideTopAt(spec: VesselSpec, r: number): number {
  const { innerRadius, liner, height, top, flange } = spec
  if (!top) return Infinity
  if (top.shape === 'flat') return height + (flange ? JOINT : 0)
  return headStart(spec) + ellipseAt(innerRadius - liner, top.depth - liner, r)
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
      .line(outer, height - flange.height * FLANGE_ROOT, 0.08)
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
    return new Profile(0, base).line(edge, base, 0.025).line(edge, y, 0.03).line(0, y).line(0, base)
  }
  const start = headStart(spec)
  const profile = new Profile(innerRadius, base)
  const bolts = boltLayout(spec)
  if (flange && bolts) {
    // A flat seat for the nuts, then a slope up to the dome.
    profile
      .line(edge, base, 0.025)
      .line(edge, base + flange.height, 0.03)
      .line(bolts.seat, base + flange.height, 0.03)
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

function skirtThickness({ wall }: VesselSpec): number {
  return Math.max(0.08, wall * 0.45)
}

/**
 * Height of the top of the stand. It ends halfway through the head, where the two are welded together,
 * so it shows neither inside the vessel nor as a gap outside it.
 */
export function skirtTop(spec: VesselSpec): number {
  if (!spec.skirt) return 0
  const { radius } = spec.skirt
  const outside = outsideBottomAt(spec, radius + skirtThickness(spec))
  return (outside + insideBottomAt(spec, radius)) / 2
}

export function skirtProfile(spec: VesselSpec): Profile | null {
  if (!spec.skirt) return null
  const { radius, bottomY } = spec.skirt
  const thickness = skirtThickness(spec)
  const foot = thickness * 2.4
  const top = skirtTop(spec)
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

/** Where the studs of a bolted joint go, worked out from the shape of the joint. */
export interface BoltLayout {
  /** Distance of each stud from the axis. */
  readonly circle: number
  /** Radius of a stud. */
  readonly radius: number
  /** Height of the top surface where the nuts sit, above the joint. */
  readonly above: number
  /** Depth of the body flange under the studs, below the joint. */
  readonly below: number
  /** The flat seat for the nuts reaches in this far from the axis. */
  readonly seat: number
}

export function boltLayout({ innerRadius, wall, top, flange }: VesselSpec): BoltLayout | null {
  if (!flange || !top) return null
  const { width, height } = flange
  const outer = innerRadius + wall
  const radius = Math.min(0.055, width * 0.2)
  const share = 0.52
  const circle = outer + width * share
  // The underside of the body flange slopes from the wall out to the rim.
  const below = height * FLANGE_ROOT - height * (FLANGE_ROOT - 1) * share
  return {
    circle,
    radius,
    above: (top.shape === 'flat' ? top.thickness : height) + JOINT,
    below,
    // Nuts are hexagons of half width 1.75 radius, so their corners reach about 2 radius out. The
    // rounded corner at the inner end of the seat needs a little more room.
    seat: Math.max(outer + width * 0.04, circle - radius * 2.3 - 0.03),
  }
}

/** Top of the nut and bottom of the stud, from the joint. */
export function boltReach({ above, below, radius }: BoltLayout): { top: number; bottom: number } {
  return { top: above + radius * 4.4, bottom: -below * 0.85 }
}

/** One stud with its nut and washer. y = 0 is the joint. */
export function boltGeometry(layout: BoltLayout): BufferGeometry {
  const { radius } = layout
  const top = layout.above
  const reach = boltReach(layout)
  const nut = (from: number, to: number) =>
    prism(6, [
      { apothem: radius, y: from },
      { apothem: radius * 1.75, y: from },
      { apothem: radius * 1.75, y: to - radius * 0.25 },
      { apothem: radius * 1.5, y: to },
      { apothem: 0, y: to },
    ])
  return join([
    pin([0, 0], radius, reach.bottom, reach.top, 10),
    pin([0, 0], radius * 2.1, top, top + radius * 0.4, 14),
    nut(top + radius * 0.4, top + radius * 3),
  ])
}
