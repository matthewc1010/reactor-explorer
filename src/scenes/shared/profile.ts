import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import { cutFaces, NO_CUT, type Cut } from './cut'

/** A point on a cross section, in metres: distance from the axis, and height. */
export type ProfilePoint = readonly [r: number, y: number]

/** A corner of a cross section. `fillet` rounds it, so that the edge catches the light. */
export type Corner = readonly [r: number, y: number, fillet?: number]

interface Segment {
  readonly points: ProfilePoint[]
  readonly normals: ProfilePoint[]
}

type Element =
  | { readonly kind: 'line'; readonly to: Corner }
  | {
      readonly kind: 'curve'
      readonly at: (t: number) => ProfilePoint
      readonly steps: number
    }

const FILLET_STEPS = 4

function lineSegment(from: ProfilePoint, to: ProfilePoint): Segment {
  const dr = to[0] - from[0]
  const dy = to[1] - from[1]
  const length = Math.hypot(dr, dy) || 1
  const normal: ProfilePoint = [dy / length, -dr / length]
  return { points: [from, to], normals: [normal, normal] }
}

/**
 * The cross section of a round part. Draw it anticlockwise, with the axis on the left: up the outside,
 * then down the inside. Each piece keeps its own exact normals, so flat walls stay flat and corners
 * stay crisp.
 */
export class Profile {
  private readonly start: ProfilePoint
  private readonly elements: Element[] = []

  constructor(r: number, y: number) {
    this.start = [r, y]
  }

  /** A closed ring from its corners. */
  static ring(corners: readonly Corner[]): Profile {
    const last = corners[corners.length - 1]!
    const first = corners[0]!
    const profile = new Profile((last[0] + first[0]) / 2, (last[1] + first[1]) / 2)
    for (const corner of corners) profile.line(...corner)
    return profile.line(...profile.start)
  }

  line(r: number, y: number, fillet = 0): this {
    this.elements.push({ kind: 'line', to: [r, y, fillet] })
    return this
  }

  curve(at: (t: number) => ProfilePoint, steps: number): this {
    this.elements.push({ kind: 'curve', at, steps })
    return this
  }

  /** Part of an ellipse centred on the axis. Angles are from the horizontal, in radians. */
  dome(centreY: number, radius: number, depth: number, from: number, to: number, steps = 28): this {
    return this.curve((t) => {
      const angle = from + (to - from) * t
      return [radius * Math.cos(angle), centreY + depth * Math.sin(angle)]
    }, steps)
  }

  /** A small raised weld on a wall that runs straight up. */
  weld(r: number, y: number, width: number): this {
    this.line(r, y - width / 2)
    return this.curve(
      (t) => [r + width * 0.16 * Math.sin(Math.PI * t) ** 2, y - width / 2 + width * t],
      6,
    )
  }

  segments(): Segment[] {
    const segments: Segment[] = []
    let at: ProfilePoint = this.start
    this.elements.forEach((element, index) => {
      if (element.kind === 'curve') {
        const points: ProfilePoint[] = []
        const normals: ProfilePoint[] = []
        for (let i = 0; i <= element.steps; i++) {
          const t = i / element.steps
          const before = element.at(t - 1e-4)
          const after = element.at(t + 1e-4)
          points.push(element.at(t))
          normals.push(lineSegment(before, after).normals[0]!)
        }
        segments.push({ points, normals })
        at = points[points.length - 1]!
        return
      }

      const [r, y, fillet = 0] = element.to
      const corner: ProfilePoint = [r, y]
      const next = this.elements[index + 1]
      const incoming = lineSegment(at, corner)
      if (fillet <= 0 || next?.kind !== 'line') {
        segments.push(incoming)
        at = corner
        return
      }

      // Round the corner with an arc that touches both lines.
      const outgoing = lineSegment(corner, [next.to[0], next.to[1]])
      const a = incoming.normals[0]!
      const b = outgoing.normals[0]!
      const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
      const back = fillet * Math.tan(Math.abs(turn) / 2)
      const begin: ProfilePoint = [corner[0] + a[1] * back, corner[1] - a[0] * back]
      const side = Math.sign(turn)
      const centre: ProfilePoint = [
        begin[0] - a[0] * fillet * side,
        begin[1] - a[1] * fillet * side,
      ]
      segments.push(lineSegment(at, begin))
      const points: ProfilePoint[] = []
      const normals: ProfilePoint[] = []
      for (let i = 0; i <= FILLET_STEPS; i++) {
        const angle = (turn * i) / FILLET_STEPS
        const n: ProfilePoint = [
          a[0] * Math.cos(angle) - a[1] * Math.sin(angle),
          a[0] * Math.sin(angle) + a[1] * Math.cos(angle),
        ]
        normals.push(n)
        points.push([centre[0] + n[0] * fillet * side, centre[1] + n[1] * fillet * side])
      }
      segments.push({ points, normals })
      at = points[points.length - 1]!
    })
    return segments
  }
}

interface Buffers {
  readonly position: number[]
  readonly normal: number[]
  readonly uv: number[]
  readonly index: number[]
}

function toGeometry({ position, normal, uv, index }: Buffers): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}

/** Turns a cross section around the y axis, leaving out the cut. UVs are in metres. */
export function revolve(
  profile: Profile,
  cut: Cut = NO_CUT,
  fullTurnSegments = 96,
): BufferGeometry {
  const buffers: Buffers = { position: [], normal: [], uv: [], index: [] }
  const { position, normal, uv, index } = buffers
  const { to } = cutFaces(cut)
  const length = Math.PI * 2 - cut.sweep
  const around = Math.max(3, Math.ceil((fullTurnSegments * length) / (Math.PI * 2)))
  const segments = profile.segments()
  const uvRadius = Math.max(...segments.flatMap(({ points }) => points.map(([r]) => r)))
  let along = 0

  for (const { points, normals } of segments) {
    // The line down the axis has no surface.
    if (points.every(([r]) => Math.abs(r) < 1e-5)) continue
    const base = position.length / 3
    points.forEach(([r, y], j) => {
      const [nr, ny] = normals[j]!
      if (j > 0) along += Math.hypot(r - points[j - 1]![0], y - points[j - 1]![1])
      for (let i = 0; i <= around; i++) {
        const angle = to + (length * i) / around
        const sin = Math.sin(angle)
        const cos = Math.cos(angle)
        position.push(r * sin, y, r * cos)
        normal.push(nr * sin, ny, nr * cos)
        uv.push(angle * uvRadius, along)
      }
    })
    const row = around + 1
    for (let j = 0; j < points.length - 1; j++) {
      for (let i = 0; i < around; i++) {
        const a = base + j * row + i
        index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
      }
    }
  }
  return toGeometry(buffers)
}

/**
 * The two flat faces that the cut leaves. A narrow band along the outline leans outwards like a
 * machined bevel, so that the edge of the cut catches the light.
 */
export function cutFaceGeometry(profile: Profile, cut: Cut, bevel = 0.012): BufferGeometry {
  const buffers: Buffers = { position: [], normal: [], uv: [], index: [] }
  if (cut.sweep <= 0) return toGeometry(buffers)

  // Join the pieces into one outline, with one normal at each point.
  const outline: { r: number; y: number; nr: number; ny: number }[] = []
  for (const { points, normals } of profile.segments()) {
    points.forEach(([r, y], i) => {
      const [nr, ny] = normals[i]!
      const last = outline[outline.length - 1]
      if (last && Math.hypot(last.r - r, last.y - y) < 1e-5) {
        last.nr += nr
        last.ny += ny
      } else outline.push({ r, y, nr, ny })
    })
  }
  const first = outline[0]!
  const last = outline[outline.length - 1]!
  if (outline.length > 1 && Math.hypot(first.r - last.r, first.y - last.y) < 1e-5) {
    first.nr += last.nr
    first.ny += last.ny
    outline.pop()
  }
  for (const point of outline) {
    const size = Math.hypot(point.nr, point.ny) || 1
    point.nr /= size
    point.ny /= size
  }
  const inner = outline.map(
    ({ r, y, nr, ny }) => new Vector2(Math.max(0, r - nr * bevel), y - ny * bevel),
  )
  const triangles = ShapeUtils.triangulateShape(inner, [])

  const { position, normal, uv, index } = buffers
  const { from, to, fromNormal, toNormal } = cutFaces(cut)
  const sides = [
    { angle: to, face: toNormal, flip: false },
    { angle: from, face: fromNormal, flip: true },
  ]
  for (const { angle, face, flip } of sides) {
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const base = position.length / 3
    const count = outline.length
    const put = (r: number, y: number, nr: number, ny: number, lean: number) => {
      const size = Math.hypot(1, lean)
      position.push(r * sin, y, r * cos)
      normal.push(
        (face[0] + nr * sin * lean) / size,
        (ny * lean) / size,
        (face[1] + nr * cos * lean) / size,
      )
      uv.push(r, y)
    }
    for (const p of inner) put(p.x, p.y, 0, 0, 0)
    outline.forEach((p, i) => put(inner[i]!.x, inner[i]!.y, p.nr, p.ny, 0.8))
    outline.forEach((p) => put(p.r, p.y, p.nr, p.ny, 0.8))
    const add = (a: number, b: number, c: number) =>
      flip ? index.push(base + a, base + c, base + b) : index.push(base + a, base + b, base + c)
    for (const [a, b, c] of triangles) {
      // triangulateShape keeps the direction of the outline, which is anticlockwise.
      add(a!, b!, c!)
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      const onAxis = outline[i]!.r < 1e-5 && outline[j]!.r < 1e-5
      if (onAxis) continue
      add(count * 2 + i, count * 2 + j, count + i)
      add(count * 2 + j, count + j, count + i)
    }
  }
  return toGeometry(buffers)
}
