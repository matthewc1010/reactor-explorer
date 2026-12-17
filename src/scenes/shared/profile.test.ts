import { Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { cutDepth, cutFaces, type Cut } from './cut'
import { cutFaceGeometry, Profile, revolve } from './profile'

const quarter: Cut = { centre: Math.PI / 4, sweep: Math.PI / 2 }

function bowl(): Profile {
  return new Profile(0, -1.2)
    .dome(0, 2.2, 1.2, -Math.PI / 2, 0)
    .line(2.2, 3, 0.05)
    .line(2, 3, 0.05)
    .line(2, 0)
    .dome(0, 2, 1, 0, -Math.PI / 2)
    .line(0, -1.2)
}

/** Every triangle must face the same way as its normals, or it would be invisible. */
function wrongWayTriangles(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const index = geometry.getIndex()!
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  let wrong = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i))
    b.fromBufferAttribute(position, index.getX(i + 1))
    c.fromBufferAttribute(position, index.getX(i + 2))
    n.fromBufferAttribute(normal, index.getX(i))
    b.sub(a)
    c.sub(a)
    const facing = b.cross(c)
    if (facing.length() > 1e-9 && facing.dot(n) < 0) wrong++
  }
  return wrong
}

describe('profile', () => {
  it('turns a vessel with every triangle facing outwards', () => {
    expect(wrongWayTriangles(revolve(bowl(), quarter))).toBe(0)
  })

  it('closes the cut with faces that look into the open wedge', () => {
    const faces = cutFaceGeometry(bowl(), quarter)
    expect(wrongWayTriangles(faces)).toBe(0)
    const position = faces.getAttribute('position')
    const sides = cutFaces(quarter)
    for (let i = 0; i < position.count; i++) {
      expect(cutDepth(sides, position.getX(i), position.getZ(i))).toBeCloseTo(0, 5)
    }
  })

  it('leaves the cut open', () => {
    const position = revolve(bowl(), quarter).getAttribute('position')
    const sides = cutFaces(quarter)
    for (let i = 0; i < position.count; i++) {
      expect(cutDepth(sides, position.getX(i), position.getZ(i))).toBeLessThan(1e-5)
    }
  })

  it('has no cut faces without a cut', () => {
    expect(cutFaceGeometry(bowl(), { centre: 0, sweep: 0 }).getAttribute('position').count).toBe(0)
  })

  it('rounds corners without moving the walls', () => {
    const ring = Profile.ring([
      [2, 0, 0.1],
      [2, 1, 0.1],
      [1, 1, 0.1],
      [1, 0, 0.1],
    ])
    const points = ring.segments().flatMap((segment) => segment.points)
    expect(Math.max(...points.map(([r]) => r))).toBeCloseTo(2)
    expect(Math.min(...points.map(([r]) => r))).toBeCloseTo(1)
    expect(points.some(([r, y]) => r > 1.99 && y > 0.99)).toBe(false)
    expect(wrongWayTriangles(revolve(ring))).toBe(0)
  })
})
