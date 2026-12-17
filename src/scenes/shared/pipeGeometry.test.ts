import { Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { fluidGeometry, pipeGeometry, type PipeSpec } from './pipeGeometry'
import { pipePath } from './pipePath'

const path = pipePath(
  [
    [0, 0, 0],
    [3, 0, 0],
    [3, 3, 0],
  ],
  0.8,
)
const spec: PipeSpec = {
  path,
  radius: 0.3,
  wall: 0.06,
  towards: [0, 0, 1],
  openings: [{ sweep: 2, from: 0.5, to: 3 }],
  flanges: [0.3, 2],
}

function wrongWayTriangles(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const index = geometry.getIndex()!
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  let wrong = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i))
    b.fromBufferAttribute(position, index.getX(i + 1)).sub(a)
    c.fromBufferAttribute(position, index.getX(i + 2)).sub(a)
    n.fromBufferAttribute(normal, index.getX(i))
    const facing = b.cross(c)
    if (facing.length() > 1e-10 && facing.dot(n) < 0) wrong++
  }
  return wrong
}

describe('pipeGeometry', () => {
  it('faces every triangle the right way, with and without slots', () => {
    expect(wrongWayTriangles(pipeGeometry(spec))).toBe(0)
    expect(wrongWayTriangles(pipeGeometry({ ...spec, openings: [] }))).toBe(0)
    expect(wrongWayTriangles(fluidGeometry(path, 0.28, [0, 0, 1]))).toBe(0)
  })

  it('leaves the slot open on the side that it should face', () => {
    const position = pipeGeometry({ ...spec, flanges: [] }).getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      // Along the straight run, inside the slot, nothing may stand in front of the flow.
      const x = position.getX(i)
      if (x < 0.6 || x > 2) continue
      expect(position.getZ(i)).toBeLessThan(0.36 * Math.cos(1) + 1e-6)
    }
  })

  it('is lean', () => {
    expect(pipeGeometry(spec).getIndex()!.count / 3).toBeLessThan(3000)
  })
})
