import { Matrix4, Vector3, type BufferGeometry } from 'three'
import { cutDepth, cutFaces, type Cut } from './cut'
import { FACE, withFace, type Face } from './faces'
import { siteAt } from './openings'
import { pipeWall } from './pipeGeometry'
import { tracePath, type FlowPath, type Point3 } from './pipePath'
import { plateGeometry } from './plate'
import { cutFaceGeometry, Profile, revolve } from './profile'
import { block, box, join, pin } from './solids'
import { nozzleProfile } from './vesselSpec'

/**
 * A pump with an upright shaft, in metres. y = 0 is the middle of the outlet. Coolant comes in from
 * below and leaves to the side. Turn the group around it for other layouts.
 */
export interface PumpSpec {
  /** Inside radius of the pipes. */
  readonly pipeRadius: number
  /** Inside radius of the casing. */
  readonly casingRadius: number
  /** Length of the outlet from the casing wall. */
  readonly outletLength: number
  /** Direction of the outlet in radians, as in `Cut`. */
  readonly outletAngle: number
  readonly motorRadius: number
  readonly motorHeight: number
}

const wallOf = ({ casingRadius }: PumpSpec) => casingRadius * 0.17

/** Heights that the parts share. */
function levels(spec: PumpSpec) {
  const R = spec.casingRadius
  const lid = Math.max(R * 0.5, spec.pipeRadius * 1.25)
  return {
    inlet: -R * 1.35,
    lid,
    top: lid + R * 0.24,
    /** Bottom of the motor. Between here and the lid, the turning shaft is in the open. */
    motor: lid + R * 1.0,
    eye: -R * 0.42,
  }
}

/** Where pipes join, and which way the coolant moves there. */
export function pumpPorts(spec: PumpSpec) {
  const reach = spec.casingRadius + wallOf(spec) + spec.outletLength
  const [x, z] = siteAt(spec.outletAngle, reach)
  return {
    inlet: [0, levels(spec).inlet, 0] as Point3,
    outlet: [x, 0, z] as Point3,
  }
}

export function pumpHeight(spec: PumpSpec): { low: number; high: number } {
  const { inlet, motor } = levels(spec)
  return { low: inlet, high: motor + spec.motorHeight * 1.14 }
}

/** Everything that does not turn, as one geometry. */
export function pumpBody(spec: PumpSpec, cut: Cut, segments: number): BufferGeometry {
  const { pipeRadius: b, casingRadius: R, motorRadius, motorHeight } = spec
  const wall = wallOf(spec)
  const { inlet, lid, top, motor } = levels(spec)
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, face: Face) => pieces.push(withFace(geometry, face))
  const addCut = (profile: Profile, outside: Face = FACE.shell) => {
    add(revolve(profile, cut, segments), outside)
    if (cut.sweep > 0) add(cutFaceGeometry(profile, cut, 0.006), FACE.section)
  }

  const neck = pipeWall(b)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const rim = R + wall * 2.5
  // The bowl: narrow where the coolant comes in, and wide around the impeller.
  const low = inlet + R * 0.3
  const high = -R * 0.12
  addCut(
    new Profile(b, inlet)
      .line(b + neck, inlet, 0.008)
      .line(b + neck, low)
      .curve((t) => [b + neck + (R + wall - b - neck) * ease(t), low + (high - low) * t], 14)
      .line(R + wall, lid - wall * 1.5, 0.03)
      .line(rim, lid - wall, 0.012)
      .line(rim, lid, 0.012)
      .line(R, lid, 0.01)
      .line(R, high)
      .curve((t) => [b + (R - b) * ease(1 - t), high + (low + R * 0.1 - high) * t], 14)
      .line(b, inlet),
  )
  // The lid, with a collar that seals the shaft.
  const shaft = R * 0.13
  addCut(
    Profile.ring([
      [shaft * 1.25, lid + 0.006],
      [rim, lid + 0.006, 0.012],
      [rim, top, 0.02],
      [shaft * 3.2, top, 0.02],
      [shaft * 2.7, top + R * 0.2, 0.02],
      [shaft * 1.25, top + R * 0.2],
    ]),
  )

  const faces = cutFaces(cut)
  const isKept = (x: number, z: number, margin: number) => cutDepth(faces, x, z) < -margin
  const bolts = 20
  for (let i = 0; i < bolts; i++) {
    const [x, z] = siteAt(((i + 0.5) / bolts) * Math.PI * 2, (R + wall + rim) / 2)
    if (!isKept(x, z, wall * 0.4)) continue
    const bolt = join([
      block(6, wall * 0.3, top, top + wall * 0.5, 0.004),
      pin([0, 0], wall * 0.17, top, top + wall * 0.8, 6),
    ])
    add(bolt.translate(x, 0, z), FACE.steel)
  }

  // The outlet. Its profile runs along y, so lay it on its side.
  const [ox, oz] = siteAt(spec.outletAngle, 1)
  const outlet = revolve(
    nozzleProfile({ innerRadius: R, wall }, { radius: b, length: spec.outletLength }, 'body'),
    undefined,
    28,
  )
  const out = new Vector3(ox, 0, oz)
  const up = new Vector3(0, 1, 0)
  outlet.applyMatrix4(new Matrix4().makeBasis(new Vector3().crossVectors(out, up), out, up))
  add(outlet, FACE.shell)

  // An open stand, so that the turning shaft can be seen.
  const posts = 8
  const ring = motorRadius * 0.82
  for (let i = 0; i < posts; i++) {
    const angle = cut.centre + ((i + 0.5) / posts) * Math.PI * 2
    const [x, z] = siteAt(angle, ring)
    if (!isKept(x, z, R * 0.06)) continue
    add(box([R * 0.11, motor - top, R * 0.075], [x, (motor + top) / 2, z], angle), FACE.paint)
  }
  addCut(
    Profile.ring([
      [ring + R * 0.12, top + 0.004],
      [ring + R * 0.12, top + R * 0.07, 0.008],
      [ring - R * 0.12, top + R * 0.07, 0.008],
      [ring - R * 0.12, top + 0.004],
    ]),
    FACE.paint,
  )

  // The motor, with cooling ribs.
  const end = motor + motorHeight
  add(block(40, motorRadius * 1.1, motor - R * 0.08, motor + R * 0.04, 0.012), FACE.paint)
  add(pin([0, 0], motorRadius * 0.9, motor, end, 40), FACE.paint)
  const ribs = 30
  for (let i = 0; i < ribs; i++) {
    const angle = (i / ribs) * Math.PI * 2
    const [x, z] = siteAt(angle, motorRadius * 0.95)
    const size = [motorRadius * 0.035, motorHeight * 0.74, motorRadius * 0.14] as const
    add(box(size, [x, motor + motorHeight * 0.47, z], angle), FACE.paint)
  }
  add(
    block(40, motorRadius * 1.04, end - motorHeight * 0.1, end - motorHeight * 0.04, 0.01),
    FACE.dark,
  )
  add(block(40, motorRadius * 0.8, end, end + motorHeight * 0.1, 0.03), FACE.paint)
  add(
    block(24, motorRadius * 0.3, end + motorHeight * 0.1, end + motorHeight * 0.14, 0.01),
    FACE.steel,
  )
  const [tx, tz] = siteAt(cut.centre + Math.PI * 0.62, motorRadius * 1.1)
  add(
    box(
      [motorRadius * 0.5, motorHeight * 0.26, motorRadius * 0.34],
      [tx, motor + motorHeight * 0.4, tz],
      cut.centre + Math.PI * 0.62,
    ),
    FACE.dark,
  )
  return join(pieces)
}

/** Number of impeller blades. The spin speed is chosen so that they never seem to turn backwards. */
const BLADES = 7

/** Everything that turns, as one geometry. */
export function pumpRotor(spec: PumpSpec): BufferGeometry {
  const { casingRadius: R } = spec
  const { top, motor, eye } = levels(spec)
  const shaft = R * 0.13
  const disc = R * 0.16
  const tip = R * 0.6
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, face: Face) => pieces.push(withFace(geometry, face))

  // A nose, then a hub that sweeps out into a disc above the blades.
  add(
    revolve(
      new Profile(0, eye)
        .curve(
          (t) => [
            shaft * 1.5 * Math.sin((t * Math.PI) / 2),
            eye + R * 0.2 * (1 - Math.cos((t * Math.PI) / 2)),
          ],
          8,
        )
        .curve(
          (t) => [
            shaft * 1.5 + (tip - shaft * 1.5) * Math.max(0, t) ** 2.6,
            eye + R * 0.2 + (disc - eye - R * 0.2) * Math.max(0, t) ** 0.8,
          ],
          10,
        )
        .line(tip, disc + R * 0.05, 0.006)
        .line(shaft * 1.6, disc + R * 0.09)
        .line(shaft, disc + R * 0.2),
      undefined,
      44,
    ),
    FACE.bronze,
  )
  add(pin([0, 0], shaft, disc + R * 0.1, motor, 24), FACE.steel)
  for (let i = 0; i < BLADES; i++) {
    const blade = plateGeometry(
      (u, v, out) => {
        // Curves away from the direction of turning, as in a real pump.
        const r = R * (0.2 + 0.64 * u)
        const angle = -1.15 * u ** 1.15 - 0.25 * (1 - v) * (1 - u)
        const hub = disc - (disc - eye - R * 0.16) * Math.max(0, 1 - u) ** 2.2
        const depth = R * (0.42 - 0.12 * u)
        out.set(Math.sin(angle) * r, hub - depth * v, Math.cos(angle) * r)
      },
      9,
      2,
      () => R * 0.036,
    )
    add(blade.rotateY((i / BLADES) * Math.PI * 2), FACE.bronze)
  }
  // A coupling in the open part of the shaft.
  const middle = (top + R * 0.2 + motor) / 2
  add(block(28, shaft * 2.3, middle + 0.004, middle + R * 0.09, 0.006), FACE.steel)
  add(block(28, shaft * 2.3, middle - R * 0.09, middle - 0.004, 0.006), FACE.steel)
  for (let i = 0; i < 6; i++) {
    const [x, z] = siteAt((i / 6) * Math.PI * 2, shaft * 1.75)
    add(pin([x, z], shaft * 0.26, middle - R * 0.12, middle + R * 0.12, 6), FACE.dark)
  }
  return join(pieces)
}

/** Where the arrows for reduced motion go. */
export function pumpArrows(spec: PumpSpec) {
  const { top, motor } = levels(spec)
  const R = spec.casingRadius
  return { y: (top + R * 0.2 + motor) / 2, radius: R * 0.36, height: R * 0.24 }
}

/** The way through: up into the eye, around with the blades, and out to the side. */
export function pumpFlowPath(spec: PumpSpec): FlowPath {
  const { casingRadius: R, outletAngle } = spec
  const { inlet, eye } = levels(spec)
  const points: Point3[] = []
  for (let i = 0; i <= 6; i++) points.push([0, inlet + ((eye - R * 0.05 - inlet) * i) / 6, 0])
  const turns = 1.2
  const steps = 44
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const r = R * 0.9 * t ** 0.75
    const [x, z] = siteAt(outletAngle - (1 - t) * turns * Math.PI * 2, r)
    points.push([x, (eye - R * 0.05) * (1 - t) ** 1.6, z])
  }
  const end = pumpPorts(spec).outlet
  for (let i = 1; i <= 6; i++) {
    const t = i / 6
    const [x, z] = siteAt(outletAngle, R * 0.9)
    points.push([x + (end[0] - x) * t, 0, z + (end[2] - z) * t])
  }
  return tracePath(points)
}
