import type { BufferGeometry } from 'three'
import type { PlateOpening } from './openings'
import { block, box, join, pin, prism, sleeve, withColour } from './solids'
import type { Site } from './types'

/**
 * One control rod, in metres. y = 0 is the tip that enters the core first, when `from` is 'top'.
 * `cluster` is many thin fingers on one spider. `blade` is a cross that slides between assemblies.
 * `single` is one thick rod in its own channel.
 */
export type RodSpec = {
  /** Length of the part that absorbs neutrons. */
  readonly length: number
  /** Length of the drive shaft behind it. */
  readonly shaft: number
  /** Distance between the rings along the shaft, which make slow movement easy to see. */
  readonly ringStep?: number
} & (
  | { readonly kind: 'cluster'; readonly fingers: readonly Site[]; readonly radius: number }
  | { readonly kind: 'blade'; readonly span: number; readonly thickness: number }
  | { readonly kind: 'single'; readonly radius: number }
)

const ABSORBER = '#3a4452'
/** Parts at the top of a cluster or blade, above `length`: the hub and its band. */
const HUB = { cluster: 0.26, blade: 0.2, single: 0 } as const
/** Corner of a 16 or 12 sided block, as a share of its half width. */
const CORNER_16 = 1 / Math.cos(Math.PI / 16)
const CORNER_12 = 1 / Math.cos(Math.PI / 12)
/** Half width of the hub at the bottom of a blade, as a share of the blade thickness. */
const BLADE_HUB = 1.2

/** Height of the wide part of a rod, absorber and hub, from its tip. Only the thin shaft is above it. */
export function rodBodyLength(spec: RodSpec): number {
  return spec.length + HUB[spec.kind]
}

/** How far the wide part of a rod reaches out from its own axis, in plan. */
export function rodReach(spec: RodSpec): number {
  if (spec.kind === 'single') return spec.radius * 1.08 * (1 / Math.cos(Math.PI / 20))
  if (spec.kind === 'blade') return Math.hypot((spec.span * 1.01) / 2, spec.thickness * 0.8)
  const fingers = Math.max(...spec.fingers.map(([x, z]) => Math.hypot(x, z)))
  return Math.max(fingers + spec.radius * 1.25, spec.radius * 2.6 * 1.25 * CORNER_16)
}

/**
 * The hole a rod needs in a plate it passes through, with `clearance` all round. Blades need a cross
 * shaped slot. Other rods need a round hole.
 */
export function rodOpening(spec: RodSpec, site: Site, clearance: number): PlateOpening {
  if (spec.kind !== 'blade') return { site, reach: rodReach(spec) + clearance }
  const hub = spec.thickness * BLADE_HUB * CORNER_12
  return {
    site,
    reach: (spec.span * 1.01) / 2 + clearance,
    width: Math.max(spec.thickness * 0.8, hub) + clearance,
  }
}

/** The narrowest part of a rod drive, as a share of its radius. A rod that rises into it must fit. */
export const DRIVE_NARROWEST = 0.56
const STEEL = '#aeb8c2'
const BAND = '#c9d1d9'

export function rodGeometry(spec: RodSpec): BufferGeometry {
  const { length, shaft } = spec
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, colour: string) =>
    pieces.push(withColour(geometry, colour))
  const tipped = (radius: number, [x, z]: Site, sides: number) => {
    const tip = prism(sides, [
      { apothem: 0, y: 0 },
      { apothem: radius * 0.45, y: 0 },
      { apothem: radius, y: radius * 1.6 },
      { apothem: radius, y: length },
    ])
    tip.translate(x, 0, z)
    return tip
  }
  let shaftRadius: number

  if (spec.kind === 'cluster') {
    const hub = spec.radius * 2.6
    const armY = length + 0.06
    for (const finger of spec.fingers) {
      const [x, z] = finger
      add(tipped(spec.radius, finger, 12), ABSORBER)
      add(pin(finger, spec.radius * 1.25, length - 0.02, length + 0.14, 10), STEEL)
      const reach = Math.hypot(x, z)
      if (reach > 1e-4) {
        add(box([spec.radius * 0.9, 0.075, reach], [x / 2, armY, z / 2], Math.atan2(x, z)), STEEL)
      }
    }
    add(block(16, hub, length - 0.02, length + 0.26), STEEL)
    add(block(16, hub * 1.25, length + 0.2, length + 0.26), BAND)
    shaftRadius = hub * 0.55
  } else if (spec.kind === 'blade') {
    const { span, thickness } = spec
    const tubes = 6
    for (const turn of [0, Math.PI / 2]) {
      add(box([span, length, thickness * 0.6], [0, length / 2, 0], turn), ABSORBER)
      // Each wing is a thin case around a row of absorber tubes.
      for (let i = 0; i < tubes * 2; i++) {
        const out = ((i + 0.5) / (tubes * 2) - 0.5) * span * 0.94
        const at: Site = turn === 0 ? [out, 0] : [0, out]
        add(pin(at, thickness * 0.5, 0.05, length, 8, true), '#6d7a89')
      }
      add(box([span * 1.01, 0.05, thickness * 1.5], [0, 0.025, 0], turn), STEEL)
      add(box([span * 1.01, 0.06, thickness * 1.6], [0, length, 0], turn), STEEL)
    }
    // Slim enough to stay in the gap between the corners of the assemblies around it.
    add(block(12, thickness * BLADE_HUB, length - 0.04, length + 0.2), STEEL)
    shaftRadius = thickness * 1.1
  } else {
    add(tipped(spec.radius, [0, 0], 20), ABSORBER)
    const joints = Math.max(2, Math.round(length / 0.7))
    for (let i = 1; i <= joints; i++) {
      const y = (length * i) / joints
      add(block(20, spec.radius * 1.08, y - 0.03, y, 0.005), STEEL)
    }
    shaftRadius = spec.radius * 0.42
  }

  const start = length - 0.01
  add(pin([0, 0], shaftRadius, start, length + shaft, 12), STEEL)
  // Rings along the shaft make slow movement easy to see.
  const step = spec.ringStep ?? 0.22
  const rings = Math.floor(shaft / step)
  for (let i = 2; i < rings; i++) {
    const y = length + i * step
    add(sleeve(12, shaftRadius * 1.22, shaftRadius * 0.9, y, y + 0.05), BAND)
  }
  return join(pieces)
}

/**
 * A rod drive on a vessel head. y = 0 is where its flange sits. `stem` reaches down into the head.
 * `light` draws it as one turned shape with fewer sides, for heads with many drives.
 */
export function driveGeometry(
  height: number,
  radius: number,
  stem: number,
  light = false,
): BufferGeometry {
  if (light) return lightDriveGeometry(height, radius, stem)
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, colour: string) =>
    pieces.push(withColour(geometry, colour))
  const dark = '#39424f'
  const pale = '#8d98a5'
  add(pin([0, 0], radius * 0.62, -stem, 0.04, 16), pale)
  add(block(20, radius * 1.12, 0, radius * 0.4), pale)
  add(block(20, radius * 1.12, radius * 0.46, radius * 0.86), pale)
  // The magnet coils that grip and lift the rod, as a stack of ribs.
  const coilTop = height * 0.5
  add(pin([0, 0], radius * 0.86, radius * 0.8, coilTop, 16), dark)
  const ribs = 7
  for (let i = 0; i < ribs; i++) {
    const y = radius * 1.4 + ((coilTop - radius * 1.8) * i) / (ribs - 1)
    add(block(20, radius, y - radius * 0.16, y + radius * 0.16), dark)
  }
  add(block(20, radius * 0.95, coilTop, coilTop + radius * 0.3), pale)
  add(pin([0, 0], radius * DRIVE_NARROWEST, coilTop, height - radius * 0.5, 16), pale)
  add(block(16, radius * 0.7, height - radius, height), dark)
  return join(pieces)
}

/** Sides of a light rod drive. Twelve is the fewest that is drawn smooth. */
const LIGHT_SIDES = 12

/**
 * The same shape as a full rod drive, as one turned outline: a stem, a flange, the stack of magnet
 * coils, a thin tube for the shaft and a cap. About a quarter of the triangles.
 */
function lightDriveGeometry(height: number, radius: number, stem: number): BufferGeometry {
  const coilTop = height * 0.5
  const ribs = 4
  const stack: { apothem: number; y: number }[] = []
  for (let i = 0; i < ribs; i++) {
    const y = radius * 1.4 + ((coilTop - radius * 1.8) * i) / (ribs - 1)
    stack.push(
      { apothem: radius * 0.86, y: y - radius * 0.22 },
      { apothem: radius, y: y - radius * 0.14 },
      { apothem: radius, y: y + radius * 0.14 },
      { apothem: radius * 0.86, y: y + radius * 0.22 },
    )
  }
  const pale = '#8d98a5'
  const dark = '#39424f'
  const lower = prism(LIGHT_SIDES, [
    { apothem: 0, y: -stem },
    { apothem: radius * 0.62, y: -stem },
    { apothem: radius * 0.62, y: 0 },
    { apothem: radius * 1.12, y: 0 },
    { apothem: radius * 1.12, y: radius * 0.86 },
    { apothem: radius * 0.86, y: radius * 0.86 },
  ])
  const coils = prism(LIGHT_SIDES, [
    { apothem: radius * 0.86, y: radius * 0.86 },
    ...stack,
    { apothem: radius * 0.86, y: coilTop },
    { apothem: radius * 0.95, y: coilTop },
    { apothem: radius * 0.95, y: coilTop + radius * 0.3 },
  ])
  const upper = prism(LIGHT_SIDES, [
    { apothem: radius * 0.95, y: coilTop + radius * 0.3 },
    { apothem: radius * DRIVE_NARROWEST, y: coilTop + radius * 0.3 },
    { apothem: radius * DRIVE_NARROWEST, y: height - radius },
    { apothem: radius * 0.7, y: height - radius },
    { apothem: radius * 0.7, y: height },
    { apothem: 0, y: height },
  ])
  return join([withColour(lower, pale), withColour(coils, dark), withColour(upper, pale)])
}
