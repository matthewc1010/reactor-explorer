import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { FACE, withFace, type Face } from './faces'
import { pipeFrames, type FlowPath, type Frame, type Point3 } from './pipePath'
import { join, prism } from './solids'

/** A slot cut along a pipe, so that the flow inside shows. */
export interface PipeOpening {
  /** How much of the round wall is missing, in radians. */
  readonly sweep: number
  /** Where the slot starts and ends, in metres along the pipe. The whole length by default. */
  readonly from?: number
  readonly to?: number
}

export interface PipeSpec {
  readonly path: FlowPath
  /** Inside radius. */
  readonly radius: number
  readonly wall: number
  /** The direction that slots face. Usually towards the camera. */
  readonly towards: Point3
  readonly openings: readonly PipeOpening[]
  /** Distances along the pipe of bolted joints. */
  readonly flanges: readonly number[]
}

/** The wall of a pipe with this inside radius. Nozzles use the same, so that they line up. */
export function pipeWall(radius: number): number {
  return Math.max(0.05, radius * 0.2)
}

interface Writer {
  readonly position: number[]
  readonly normal: number[]
  readonly uv: number[]
  readonly face: number[]
  readonly along: number[]
  readonly index: number[]
}

/** A point of a cross section: on the opening side (x) and across (y), with its normal. */
type Outline = readonly [x: number, y: number, nx: number, ny: number]

const scratch = [new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const

/** Adds two triangles so that they face the same way as their first normal. */
function addQuad({ position, normal, index }: Writer, a: number, b: number, c: number, d: number) {
  const [p, q, r, n] = scratch
  p.fromArray(position, a * 3)
  q.fromArray(position, b * 3).sub(p)
  r.fromArray(position, c * 3).sub(p)
  n.fromArray(normal, a * 3)
  if (q.cross(r).dot(n) >= 0) index.push(a, b, c, b, d, c)
  else index.push(a, c, b, b, c, d)
}

function sweepStrip(
  out: Writer,
  frames: readonly Frame[],
  outline: readonly Outline[],
  face: Face,
  length: number,
) {
  const base = out.position.length / 3
  for (const { place, facing, side, distance } of frames) {
    let around = 0
    outline.forEach(([x, y, nx, ny], i) => {
      const before = outline[i - 1]
      if (before) around += Math.hypot(x - before[0], y - before[1])
      out.position.push(
        place.x + facing.x * x + side.x * y,
        place.y + facing.y * x + side.y * y,
        place.z + facing.z * x + side.z * y,
      )
      out.normal.push(
        facing.x * nx + side.x * ny,
        facing.y * nx + side.y * ny,
        facing.z * nx + side.z * ny,
      )
      out.uv.push(around, distance)
      out.face.push(face)
      out.along.push(distance / length)
    })
  }
  const row = outline.length
  for (let j = 0; j < frames.length - 1; j++) {
    for (let i = 0; i < row - 1; i++) {
      const a = base + j * row + i
      addQuad(out, a, a + 1, a + row, a + row + 1)
    }
  }
}

/** A flat end between two radii. `way` is 1 to face along the pipe and -1 to face back. */
function addEnd(
  out: Writer,
  frame: Frame,
  angles: readonly number[],
  inner: number,
  outer: number,
  way: 1 | -1,
  length: number,
) {
  const { place, direction, facing, side, distance } = frame
  const base = out.position.length / 3
  for (const angle of angles) {
    for (const r of [inner, outer]) {
      const x = Math.cos(angle) * r
      const y = Math.sin(angle) * r
      out.position.push(
        place.x + facing.x * x + side.x * y,
        place.y + facing.y * x + side.y * y,
        place.z + facing.z * x + side.z * y,
      )
      out.normal.push(direction.x * way, direction.y * way, direction.z * way)
      out.uv.push(x, y)
      out.face.push(FACE.section)
      out.along.push(distance / length)
    }
  }
  for (let i = 0; i < angles.length - 1; i++) {
    const a = base + i * 2
    addQuad(out, a, a + 1, a + 2, a + 3)
  }
}

const spread = (from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)

interface Tube {
  readonly inner: number
  readonly outer: number
  /** Half of the missing angle. 0 is a closed tube. */
  readonly half: number
  readonly lining: boolean
  readonly around: number
}

function addTube(out: Writer, frames: readonly Frame[], tube: Tube, length: number) {
  const { inner, outer, half, lining, around } = tube
  const share = 1 - half / Math.PI
  const angles = spread(half, Math.PI * 2 - half, Math.max(6, Math.round(around * share)))
  const round = (r: number, sign: number) =>
    angles.map((a): Outline => [
      Math.cos(a) * r,
      Math.sin(a) * r,
      Math.cos(a) * sign,
      Math.sin(a) * sign,
    ])
  sweepStrip(out, frames, round(outer, 1), FACE.shell, length)
  if (lining) sweepStrip(out, frames, round(inner, -1), FACE.lining, length)
  if (half <= 0) return

  // The two long faces of the slot: a thin lining coloured by temperature, steel, and a bevel.
  const thickness = outer - inner
  const bevel = Math.min(0.012, thickness * 0.2)
  const stripe = lining ? inner + Math.min(0.022, thickness * 0.3) : inner
  for (const way of [1, -1]) {
    const cos = Math.cos(half)
    const sin = Math.sin(half) * way
    // Points into the slot.
    const nx = Math.sin(half)
    const ny = -Math.cos(half) * way
    const at = (r: number, back = 0): Outline => [cos * r - nx * back, sin * r - ny * back, nx, ny]
    if (lining) sweepStrip(out, frames, [at(inner), at(stripe)], FACE.heat, length)
    sweepStrip(out, frames, [at(stripe), at(outer - bevel)], FACE.section, length)
    const lean = Math.SQRT1_2
    const tilt = (point: Outline): Outline => [
      point[0],
      point[1],
      (nx + cos) * lean,
      (ny + sin) * lean,
    ]
    sweepStrip(
      out,
      frames,
      [tilt(at(outer - bevel)), tilt(at(outer, bevel * 0.5))],
      FACE.section,
      length,
    )
  }
}

/** The wall of a pipe with its slots and bolted joints, as one geometry. */
export function pipeGeometry(spec: PipeSpec, around = 28): BufferGeometry {
  const { path, radius, wall, towards, flanges } = spec
  const { length } = path
  const out: Writer = { position: [], normal: [], uv: [], face: [], along: [], index: [] }
  const outer = radius + wall
  const framesFor = (from: number, to: number) => pipeFrames(path, path.stops(from, to), towards)

  // Split the pipe into closed and open lengths.
  const slots = [...spec.openings]
    .map(({ sweep, from = 0, to = length }) => ({
      half: sweep / 2,
      from: Math.max(0, from),
      to: Math.min(length, to),
    }))
    .filter(({ from, to, half }) => to > from && half > 0)
    .sort((a, b) => a.from - b.from)
  const lengths: { from: number; to: number; half: number }[] = []
  let reached = 0
  for (const slot of slots) {
    if (slot.from > reached + 1e-4) lengths.push({ from: reached, to: slot.from, half: 0 })
    lengths.push({ ...slot, from: Math.max(slot.from, reached) })
    reached = slot.to
  }
  if (reached < length - 1e-4) lengths.push({ from: reached, to: length, half: 0 })

  lengths.forEach(({ from, to, half }, i) => {
    const frames = framesFor(from, to)
    addTube(out, frames, { inner: radius, outer, half, lining: true, around }, length)
    const first = frames[0]!
    const last = frames[frames.length - 1]!
    const ring = (gap: number) => spread(gap, Math.PI * 2 - gap, around)
    if (i === 0) addEnd(out, first, ring(half), radius, outer, -1, length)
    if (i === lengths.length - 1) addEnd(out, last, ring(half), radius, outer, 1, length)
    // Where a slot stops, close the end of the wall that is whole.
    const across = spread(-half, half, 10)
    if (half > 0 && lengths[i - 1]?.half === 0) addEnd(out, first, across, radius, outer, 1, length)
    if (half > 0 && lengths[i + 1]?.half === 0) addEnd(out, last, across, radius, outer, -1, length)
  })

  const rim = outer + wall * 0.95
  const thick = wall * 0.62
  const bolts: BufferGeometry[] = []
  for (const distance of flanges) {
    const half = lengths.find(({ from, to }) => distance >= from && distance <= to)?.half ?? 0
    const gap = thick * 0.12
    for (const [from, to] of [
      [distance - thick - gap, distance - gap],
      [distance + gap, distance + thick + gap],
    ] as const) {
      const frames = framesFor(Math.max(0, from), Math.min(length, to))
      addTube(out, frames, { inner: outer * 0.99, outer: rim, half, lining: false, around }, length)
      const angles = spread(half, Math.PI * 2 - half, around)
      addEnd(out, frames[0]!, angles, outer * 0.99, rim, -1, length)
      addEnd(out, frames[frames.length - 1]!, angles, outer * 0.99, rim, 1, length)
    }
    const [frame] = pipeFrames(path, [Math.min(length, Math.max(0, distance))], towards)
    const size = wall * 0.2
    const reach = thick * 1.75
    const count = 12
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * Math.PI * 2
      const fromSlot = Math.min(angle, Math.PI * 2 - angle)
      if (fromSlot < half + 0.12) continue
      const bolt = prism(6, [
        { apothem: 0, y: -reach },
        { apothem: size, y: -reach },
        { apothem: size, y: reach },
        { apothem: 0, y: reach },
      ])
      const r = (outer + rim) / 2 + size * 0.2
      const { facing, side, direction, place } = frame!
      const centre = place
        .clone()
        .addScaledVector(facing, Math.cos(angle) * r)
        .addScaledVector(side, Math.sin(angle) * r)
      bolt.applyMatrix4(new Matrix4().makeBasis(side, direction, facing).setPosition(centre))
      bolts.push(withFace(bolt, FACE.steel, distance / length))
    }
  }

  const tube = new BufferGeometry()
  tube.setAttribute('position', new Float32BufferAttribute(out.position, 3))
  tube.setAttribute('normal', new Float32BufferAttribute(out.normal, 3))
  tube.setAttribute('uv', new Float32BufferAttribute(out.uv, 2))
  tube.setAttribute('aFace', new Float32BufferAttribute(out.face, 1))
  tube.setAttribute('aAlong', new Float32BufferAttribute(out.along, 1))
  tube.setIndex(out.index)
  return bolts.length > 0 ? join([tube, ...bolts]) : tube
}

/** The coolant that fills a pipe, open at both ends. UVs are around (0 to 1) and metres. */
export function fluidGeometry(
  path: FlowPath,
  radius: number,
  towards: Point3,
  around = 20,
): BufferGeometry {
  const { length } = path
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const frames = pipeFrames(path, path.stops(0, length), towards)
  for (const { place, facing, side, distance } of frames) {
    for (let i = 0; i <= around; i++) {
      const angle = (i / around) * Math.PI * 2
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const n = [0, 1, 2].map((k) => facing.getComponent(k) * cos + side.getComponent(k) * sin) as [
        number,
        number,
        number,
      ]
      normal.push(...n)
      position.push(place.x + n[0] * radius, place.y + n[1] * radius, place.z + n[2] * radius)
      uv.push(i / around, distance)
    }
  }
  const row = around + 1
  for (let j = 0; j < frames.length - 1; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * row + i
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}
