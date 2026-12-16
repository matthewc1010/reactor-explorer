import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { pipeFrames, pipePath, tracePath } from './pipePath'

const place = new Vector3()
const direction = new Vector3()

describe('pipePath', () => {
  const corner = pipePath(
    [
      [0, 0, 0],
      [4, 0, 0],
      [4, 3, 0],
    ],
    1,
  )

  it('shortens the route by cutting corners with round bends', () => {
    expect(corner.length).toBeCloseTo(3 + Math.PI / 2 + 2)
  })

  it('starts and ends where it should', () => {
    corner.at(0, place, direction)
    expect(place.toArray()).toEqual([0, 0, 0])
    corner.at(corner.length, place, direction)
    expect(place.distanceTo(new Vector3(4, 3, 0))).toBeCloseTo(0)
    expect(direction.distanceTo(new Vector3(0, 1, 0))).toBeCloseTo(0)
  })

  it('never jumps or kinks', () => {
    const before = new Vector3()
    const beforeDirection = new Vector3()
    corner.at(0, before, beforeDirection)
    for (let d = 0.01; d <= corner.length; d += 0.01) {
      corner.at(d, place, direction)
      expect(place.distanceTo(before)).toBeLessThan(0.0101)
      expect(direction.angleTo(beforeDirection)).toBeLessThan(0.02)
      expect(direction.length()).toBeCloseTo(1)
      before.copy(place)
      beforeDirection.copy(direction)
    }
  })

  it('shrinks a bend that does not fit', () => {
    const tight = pipePath(
      [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [2, 1, 0],
      ],
      5,
    )
    tight.at(tight.length, place, direction)
    expect(place.distanceTo(new Vector3(2, 1, 0))).toBeCloseTo(0)
  })

  it('puts rings only where they are needed', () => {
    const stops = corner.stops(0, corner.length)
    expect(stops.length).toBeLessThan(14)
    expect([...stops].sort((a, b) => a - b)).toEqual(stops)
  })
})

describe('tracePath', () => {
  it('follows its points', () => {
    const path = tracePath([
      [0, 0, 0],
      [1, 0, 0],
      [1, 2, 0],
    ])
    expect(path.length).toBeCloseTo(3)
    path.at(2, place, direction)
    expect(place.toArray()).toEqual([1, 1, 0])
  })
})

describe('pipeFrames', () => {
  it('keeps the opening on one side, and every axis square', () => {
    const path = pipePath(
      [
        [0, 0, 0],
        [3, 0, 0],
        [3, 3, 0],
        [3, 3, 4],
      ],
      0.6,
    )
    for (const frame of pipeFrames(path, path.stops(0, path.length), [0, 0, 1])) {
      expect(frame.facing.length()).toBeCloseTo(1)
      expect(frame.facing.dot(frame.direction)).toBeCloseTo(0)
      expect(frame.side.length()).toBeCloseTo(1)
      if (frame.place.z < 0.01) expect(frame.facing.z).toBeGreaterThan(0.9)
    }
  })
})
