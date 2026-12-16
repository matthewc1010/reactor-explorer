import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

/**
 * A thin curved plate, such as a blade. `surface` gives the middle of the plate for u and v from 0 to
 * 1. The plate gets two sides and closed edges.
 */
export function plateGeometry(
  surface: (u: number, v: number, out: Vector3) => void,
  stepsU: number,
  stepsV: number,
  thickness: (u: number, v: number) => number,
): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  const [p, du, dv, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  const row = stepsV + 1
  const count = (stepsU + 1) * row
  for (const side of [1, -1]) {
    for (let i = 0; i <= stepsU; i++) {
      for (let j = 0; j <= stepsV; j++) {
        const u = i / stepsU
        const v = j / stepsV
        surface(u, v, p)
        surface(u + 1e-3, v, du)
        surface(u, v + 1e-3, dv)
        n.crossVectors(du.sub(p), dv.sub(p)).normalize()
        const half = (thickness(u, v) / 2) * side
        position.push(p.x + n.x * half, p.y + n.y * half, p.z + n.z * half)
        normal.push(n.x * side, n.y * side, n.z * side)
      }
    }
  }
  for (let i = 0; i < stepsU; i++) {
    for (let j = 0; j < stepsV; j++) {
      const a = i * row + j
      const b = a + row
      index.push(a, b, a + 1, b, b + 1, a + 1)
      const c = a + count
      const d = b + count
      index.push(c, c + 1, d, d, c + 1, d + 1)
    }
  }
  // Edges join the two sides. They are thin, so they can share the normals of the sides.
  const rim: number[] = []
  for (let j = 0; j < stepsV; j++) rim.push(j)
  for (let i = 0; i < stepsU; i++) rim.push(i * row + stepsV)
  for (let j = stepsV; j > 0; j--) rim.push(stepsU * row + j)
  for (let i = stepsU; i > 0; i--) rim.push(i * row)
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length]!
    index.push(a, b, a + count, b, b + count, a + count)
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setIndex(index)
  return geometry
}
