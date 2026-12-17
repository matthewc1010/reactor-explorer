import { Vector3 } from 'three'

export type Point3 = readonly [x: number, y: number, z: number]

/** A line through space that coolant follows. Distances are in metres from the start. */
export interface FlowPath {
  readonly length: number
  /** Writes the place and the unit direction at a distance. Distances past the ends are clamped. */
  at(distance: number, place: Vector3, direction: Vector3): void
  /** Distances that a tube needs rings at: few on straight parts, and more in bends. */
  stops(from: number, to: number): number[]
}

interface Piece {
  readonly start: number
  readonly length: number
  readonly from: Vector3
  readonly direction: Vector3
  /** Towards the inside of the bend. Missing on straight pieces. */
  readonly inward?: Vector3
  readonly radius: number
}

/** Largest turn between two rings in a bend. */
const RING_TURN = Math.PI / 14

/** Straight runs joined by round bends, like real pipework. Bends shrink where there is no room. */
export function pipePath(points: readonly Point3[], bendRadius: number): FlowPath {
  if (points.length < 2) throw new Error('A pipe needs at least two points')
  const corners = points.map((point) => new Vector3(...point))
  const pieces: Piece[] = []
  let total = 0
  const add = (piece: Omit<Piece, 'start'>) => {
    if (piece.length < 1e-6) return
    pieces.push({ ...piece, start: total })
    total += piece.length
  }

  let from = corners[0]!
  for (let i = 1; i < corners.length; i++) {
    const corner = corners[i]!
    const direction = corner.clone().sub(from)
    const run = direction.length()
    direction.normalize()
    const next = corners[i + 1]
    if (!next) {
      add({ from, direction, length: run, radius: 0 })
      break
    }
    const onward = next.clone().sub(corner)
    const onwardRun = onward.length()
    onward.normalize()
    const turn = direction.angleTo(onward)
    if (turn < 1e-3) {
      add({ from, direction, length: run, radius: 0 })
      from = corner
      continue
    }
    const isLast = i === corners.length - 2
    const room = Math.min(run, isLast ? onwardRun : onwardRun / 2)
    const setback = Math.min(bendRadius * Math.tan(turn / 2), room)
    const radius = setback / Math.tan(turn / 2)
    add({ from, direction, length: run - setback, radius: 0 })
    const inward = onward.clone().addScaledVector(direction, -onward.dot(direction)).normalize()
    const bendStart = corner.clone().addScaledVector(direction, -setback)
    add({ from: bendStart, direction, inward, length: turn * radius, radius })
    from = corner.clone().addScaledVector(onward, setback)
  }

  const pieceAt = (distance: number) => {
    let found = pieces[0]!
    for (const piece of pieces) if (piece.start <= distance) found = piece
    return found
  }

  return {
    length: total,
    at(distance, place, direction) {
      const clamped = Math.min(total, Math.max(0, distance))
      const piece = pieceAt(clamped)
      const along = clamped - piece.start
      if (!piece.inward) {
        place.copy(piece.from).addScaledVector(piece.direction, along)
        direction.copy(piece.direction)
        return
      }
      const angle = along / piece.radius
      place
        .copy(piece.from)
        .addScaledVector(piece.direction, piece.radius * Math.sin(angle))
        .addScaledVector(piece.inward, piece.radius * (1 - Math.cos(angle)))
      direction
        .copy(piece.direction)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(piece.inward, Math.sin(angle))
    },
    stops(from, to) {
      const stops = [from]
      for (const piece of pieces) {
        const end = piece.start + piece.length
        const steps = piece.inward ? Math.ceil(piece.length / piece.radius / RING_TURN) : 1
        for (let i = 0; i <= steps; i++) {
          const stop = piece.start + ((end - piece.start) * i) / steps
          if (stop > from + 1e-4 && stop < to - 1e-4 && stop > stops[stops.length - 1]! + 1e-4) {
            stops.push(stop)
          }
        }
      }
      stops.push(to)
      return stops
    },
  }
}

/** A path through many close points, for flow inside machines. */
export function tracePath(points: readonly Point3[]): FlowPath {
  const places = points.map((point) => new Vector3(...point))
  const reached = [0]
  for (let i = 1; i < places.length; i++) {
    reached.push(reached[i - 1]! + places[i]!.distanceTo(places[i - 1]!))
  }
  const total = reached[reached.length - 1]!
  return {
    length: total,
    at(distance, place, direction) {
      const clamped = Math.min(total, Math.max(0, distance))
      let i = 1
      while (i < places.length - 1 && reached[i]! < clamped) i++
      const before = places[i - 1]!
      const after = places[i]!
      const span = reached[i]! - reached[i - 1]! || 1
      direction.copy(after).sub(before).normalize()
      place.copy(before).lerp(after, (clamped - reached[i - 1]!) / span)
    },
    stops: (from, to) => [from, ...reached.filter((d) => d > from && d < to), to],
  }
}

export interface Frame {
  readonly distance: number
  readonly place: Vector3
  readonly direction: Vector3
  /** Square to the pipe, and as close as possible to the way that the opening should face. */
  readonly facing: Vector3
  /** Square to both. */
  readonly side: Vector3
}

/**
 * Axes for drawing a tube. Where the pipe runs straight towards `towards`, there is no best way to
 * face, so the last one carries on.
 */
export function pipeFrames(path: FlowPath, distances: readonly number[], towards: Point3): Frame[] {
  const wanted = new Vector3(...towards).normalize()
  const last = new Vector3()
  return distances.map((distance) => {
    const place = new Vector3()
    const direction = new Vector3()
    path.at(distance, place, direction)
    const facing = wanted.clone().addScaledVector(direction, -wanted.dot(direction))
    if (facing.length() < 0.2) {
      if (last.lengthSq() === 0) last.set(direction.y, direction.z, direction.x)
      facing.copy(last).addScaledVector(direction, -last.dot(direction))
    }
    facing.normalize()
    last.copy(facing)
    return {
      distance,
      place,
      direction,
      facing,
      side: new Vector3().crossVectors(direction, facing),
    }
  })
}
