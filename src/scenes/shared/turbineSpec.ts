import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three'
import { cutDepth, cutFaces, type Cut } from './cut'
import { FACE, withFace, type Face } from './faces'
import type { FlowRadius } from './flowMaterials'
import { siteAt } from './openings'
import { tracePath, type FlowPath, type Point3 } from './pipePath'
import { plateGeometry } from './plate'
import { cutFaceGeometry, Profile, revolve } from './profile'
import { block, box, join, pin } from './solids'
import { nozzleProfile } from './vesselSpec'

/**
 * A turbine in metres. Its own axis is y: steam or gas goes in near y = 0 and out near the other end.
 * `Turbine` lays it on its side, so that the shaft runs along x.
 */
export interface TurbineSpec {
  readonly length: number
  /** Inside radius of the casing at the first and last stage. It grows as the steam expands. */
  readonly inletRadius: number
  readonly outletRadius: number
  readonly stages: number
  /** Blades in each stage. */
  readonly blades: number
  readonly inletPipe: number
  readonly outletPipe: number
}

/** Open at the top and towards the viewer. */
export const TURBINE_CUT: Cut = { centre: -Math.PI * 0.33, sweep: Math.PI * 0.94 }

/** Places along the machine, as a share of its length. */
const FIRST = 0.2
const LAST = 0.76

const tipRadius = ({ inletRadius, outletRadius }: TurbineSpec, share: number) =>
  inletRadius + (outletRadius - inletRadius) * Math.min(1, Math.max(0, share)) ** 1.5
const hubRadius = (spec: TurbineSpec, share: number) =>
  spec.inletRadius * (0.6 + 0.24 * Math.min(1, Math.max(0, share)))
const shaftRadius = (spec: TurbineSpec) => spec.inletRadius * 0.24
const wallOf = (spec: TurbineSpec) => spec.inletRadius * 0.15

/** How far the shaft sticks out at each end. */
export const turbineShaftReach = (spec: TurbineSpec) => spec.inletRadius * 1.5

function shape(spec: TurbineSpec) {
  const wall = wallOf(spec)
  const chest = spec.inletRadius + wall * 1.6
  const hood = spec.outletRadius * 1.14
  const chestEnd = spec.length * (FIRST - 0.045)
  const hoodStart = spec.length * (LAST + 0.045)
  return { wall, chest, hood, chestEnd, hoodStart }
}

export function turbineBores(spec: TurbineSpec) {
  const { chestEnd, hoodStart } = shape(spec)
  return {
    inlet: { angle: Math.PI, y: chestEnd * 0.56, radius: spec.inletPipe },
    outlet: { angle: Math.PI * 0.5, y: (hoodStart + spec.length) / 2, radius: spec.outletPipe },
  }
}

const INLET_LENGTH = 0.9

/**
 * Where pipes join once the machine lies on its side: x along the shaft, y up. Steam comes in from
 * behind and leaves below, towards the condenser.
 */
export function turbinePorts(spec: TurbineSpec): { inlet: Point3; outlet: Point3 } {
  const { wall, chest, hood } = shape(spec)
  const { inlet, outlet } = turbineBores(spec)
  return {
    inlet: [inlet.y, 0, -(chest + wall + spec.inletRadius * INLET_LENGTH)],
    outlet: [outlet.y, -(hood + wall + spec.inletRadius * 0.5), 0],
  }
}

/** Everything that does not turn, except the fixed blades. */
export function turbineCasing(spec: TurbineSpec, cut: Cut, segments: number): BufferGeometry {
  const { length: L, inletRadius } = spec
  const { wall, chest, hood, chestEnd, hoodStart } = shape(spec)
  const seal = shaftRadius(spec) * 1.18
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, face: Face) => pieces.push(withFace(geometry, face))
  const coneAt = (extra: number) => (t: number) => {
    const y = chestEnd + (hoodStart - chestEnd) * t
    return [tipRadius(spec, (y / L - FIRST) / (LAST - FIRST)) + extra, y] as const
  }
  const start = coneAt(0)(0)[0]
  const end = coneAt(0)(1)[0]

  const profile = new Profile(seal, 0)
    .line(chest + wall, 0, 0.05)
    .line(chest + wall, chestEnd, 0.04)
    .line(start + wall, chestEnd)
    .curve(coneAt(wall), 16)
    .line(hood + wall, hoodStart, 0.04)
    .line(hood + wall, L, 0.07)
    .line(seal, L)
    .line(seal, L - wall)
    .line(hood, L - wall, 0.04)
    .line(hood, hoodStart + wall, 0.03)
    .line(end, hoodStart + wall * 0.9)
    .line(end, hoodStart)
    .curve((t) => coneAt(0)(1 - t), 16)
    .line(start, chestEnd - wall * 0.9)
    .line(chest, chestEnd - wall, 0.03)
    .line(chest, wall, 0.03)
    .line(seal, wall)
    .line(seal, 0)
  add(revolve(profile, cut, segments), FACE.shell)
  if (cut.sweep > 0) add(cutFaceGeometry(profile, cut, 0.008), FACE.section)

  // Strengthening ribs around the cone.
  for (const share of [0.3, 0.46, 0.62]) {
    const y = L * share
    const r = tipRadius(spec, (share - FIRST) / (LAST - FIRST)) + wall
    const rib = Profile.ring([
      [r - 0.01, y - wall * 0.3],
      [r + wall * 0.55, y - wall * 0.3, 0.01],
      [r + wall * 0.55, y + wall * 0.3, 0.01],
      [r - 0.01, y + wall * 0.3],
    ])
    add(revolve(rib, cut, segments), FACE.shell)
    if (cut.sweep > 0) add(cutFaceGeometry(rib, cut, 0.004), FACE.section)
  }

  const bores = turbineBores(spec)
  const pipes = [
    { bore: bores.inlet, inside: chest, reach: inletRadius * INLET_LENGTH },
    { bore: bores.outlet, inside: hood, reach: inletRadius * 0.5 },
  ]
  for (const { bore, inside, reach } of pipes) {
    const [x, z] = siteAt(bore.angle, 1)
    const out = new Vector3(x, 0, z)
    const along = new Vector3(0, 1, 0)
    const nozzle = revolve(
      nozzleProfile({ innerRadius: inside, wall }, { radius: bore.radius, length: reach }, 'body'),
      undefined,
      36,
    )
    nozzle.applyMatrix4(
      new Matrix4()
        .makeBasis(new Vector3().crossVectors(out, along), out, along)
        .setPosition(0, bore.y, 0),
    )
    add(nozzle, FACE.shell)
  }

  // Bearings on each side, on blocks that stand on the floor below.
  const floor = turbineFloor(spec)
  const bearing = shaftRadius(spec) * 2.5
  for (const y of [-bearing * 1.15, L + bearing * 1.15]) {
    const housing = block(8, bearing, y - bearing * 0.6, y + bearing * 0.6, 0.02)
    add(housing, FACE.paint)
    add(box([floor, bearing * 0.8, bearing * 1.2], [floor / 2, y, 0]), FACE.shell)
    for (const z of [-0.72, 0.72]) {
      const post = [floor * 0.96, bearing * 0.34, bearing * 0.26] as const
      add(box(post, [floor / 2, y, z * bearing]), FACE.paint)
    }
    add(box([0.08, bearing * 1.7, bearing * 2.6], [floor - 0.04, y, 0]), FACE.dark)
    for (const z of [-1, 1]) {
      add(
        box([bearing * 0.2, bearing * 1.3, bearing * 0.3], [0, y, z * bearing * 1.05]),
        FACE.steel,
      )
    }
  }
  return join(pieces)
}

/** Distance from the shaft down to the floor. */
export function turbineFloor(spec: TurbineSpec): number {
  const { wall, hood } = shape(spec)
  return hood + wall + spec.inletRadius * 0.55
}

/** The shaft and its discs. It is round, so its shadow does not change when it turns. */
export function turbineRotor(spec: TurbineSpec): BufferGeometry {
  const { length: L, stages } = spec
  const shaft = shaftRadius(spec)
  const reach = turbineShaftReach(spec)
  const pieces: BufferGeometry[] = []
  const add = (geometry: BufferGeometry, face: Face) => pieces.push(withFace(geometry, face))
  const pitch = (L * (LAST - FIRST)) / (stages - 1)
  const profile = new Profile(0, -reach).line(shaft * 0.9, -reach, 0.01)
  profile.line(shaft * 0.9, 0).line(shaft, 0.001)
  for (let i = 0; i < stages; i++) {
    const share = i / (stages - 1)
    const y = L * FIRST + pitch * i
    const hub = hubRadius(spec, share)
    const half = pitch * 0.24
    const neck = i === 0 ? shaft : hub * 0.72
    profile
      .line(neck, y - half)
      .line(hub, y - half, 0.012)
      .line(hub, y + half, 0.012)
    profile.line(i === stages - 1 ? shaft : hub * 0.72, y + half)
  }
  profile
    .line(shaft, L)
    .line(shaft * 0.9, L + 0.001)
    .line(shaft * 0.9, L + reach, 0.01)
    .line(0, L + reach)
  add(revolve(profile, undefined, 40), FACE.steel)
  // A coupling at the far end, where a generator joins.
  const flange = L + reach
  add(block(32, shaft * 1.9, flange - shaft * 0.55, flange, 0.01), FACE.steel)
  for (let i = 0; i < 8; i++) {
    const [x, z] = siteAt((i / 8) * Math.PI * 2, shaft * 1.4)
    add(pin([x, z], shaft * 0.17, flange - shaft * 0.75, flange + shaft * 0.12, 6), FACE.dark)
  }
  return join(pieces)
}

/**
 * One blade, 1 tall along +z and 1 deep along y, standing on the hub. It twists from root to tip, as
 * turbine blades do, because the tip moves faster than the root.
 */
export function bladeGeometry(lean: 1 | -1): BufferGeometry {
  return withFace(
    plateGeometry(
      (u, v, out) => {
        const twist = lean * (0.35 + 0.6 * u)
        const along = v - 0.5
        const bow = lean * 0.2 * (1 - 4 * along * along)
        out.set(along * Math.sin(twist) + bow * Math.cos(twist), along * Math.cos(twist), u)
      },
      3,
      3,
      (_, v) => 0.1 * (1 - 0.75 * v) + 0.015,
    ),
    FACE.blade,
  )
}

/** Where every blade goes. Fixed blades stand in front of each turning row, and are cut away too. */
export function bladePlaces(spec: TurbineSpec, kind: 'turning' | 'fixed', cut: Cut): Matrix4[] {
  const { length: L, stages, blades } = spec
  const pitch = (L * (LAST - FIRST)) / (stages - 1)
  const faces = cutFaces(cut)
  const places: Matrix4[] = []
  const turn = new Quaternion()
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < stages; i++) {
    const share = (kind === 'fixed' ? i - 0.5 : i) / (stages - 1)
    const y = L * FIRST + pitch * (kind === 'fixed' ? i - 0.5 : i)
    const root = hubRadius(spec, share) * (kind === 'fixed' ? 0.86 : 0.985)
    const tip = tipRadius(spec, share) * (kind === 'fixed' ? 1.01 : 0.965)
    const depth = pitch * 0.38
    for (let k = 0; k < blades; k++) {
      const angle = ((k + (i % 2) * 0.5) / blades) * Math.PI * 2
      const [x, z] = siteAt(angle, root)
      if (kind === 'fixed') {
        const [tx, tz] = siteAt(angle, tip)
        if (cutDepth(faces, tx, tz) > -0.02) continue
      }
      turn.setFromAxisAngle(up, angle)
      places.push(
        new Matrix4().compose(new Vector3(x, y, z), turn, new Vector3(depth, depth, tip - root)),
      )
    }
  }
  return places
}

/** The way through: straight along, in the ring between the discs and the casing. */
export function turbineFlow(spec: TurbineSpec): {
  path: FlowPath
  radius: (share: number) => FlowRadius
} {
  const { length: L } = spec
  const from = shape(spec).chestEnd * 0.5
  const to = L * 0.94
  return {
    path: tracePath([
      [0, from, 0],
      [0, to, 0],
    ]),
    radius: (share) => {
      const stage = ((from + (to - from) * share) / L - FIRST) / (LAST - FIRST)
      return [hubRadius(spec, stage) * 1.02, tipRadius(spec, stage)]
    },
  }
}

/** Around the shaft behind the last stage, where the open casing shows it best. */
export function turbineArrows(spec: TurbineSpec) {
  return {
    y: (shape(spec).hoodStart + spec.length) / 2,
    radius: shaftRadius(spec) * 1.5,
    height: spec.inletRadius * 0.62,
  }
}
