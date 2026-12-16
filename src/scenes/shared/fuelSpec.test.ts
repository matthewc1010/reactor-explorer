import { describe, expect, it } from 'vitest'
import { fuelGeometry, guideSites, type FuelSpec } from './fuelSpec'

const square: FuelSpec = {
  shape: 'square',
  width: 0.3,
  height: 3,
  pinsAcross: 9,
  pinRadius: 0.012,
  spacers: 5,
}
const specs: FuelSpec[] = [
  square,
  { ...square, shape: 'hex', wrapper: true },
  { ...square, shape: 'round', pinsAcross: 5 },
]

describe('fuel', () => {
  it.each(specs)('builds a $shape assembly of the right size', (spec) => {
    for (const detail of ['whole', 'sliced'] as const) {
      const geometry = fuelGeometry(spec, detail)
      geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox!
      expect(min.y).toBeLessThan(0)
      expect(max.y).toBeGreaterThan(spec.height)
      expect(max.z - min.z).toBeCloseTo(spec.width, 1)
      const bad = [...geometry.getAttribute('position').array].some(Number.isNaN)
      expect(bad).toBe(false)
    }
  })

  it('leaves guide tubes on the row that the cut goes through', () => {
    const sites = guideSites(square)
    expect(sites).toHaveLength(9)
    expect(sites.filter(([x]) => Math.abs(x) < 1e-9)).toHaveLength(3)
  })

  it('draws fewer triangles for assemblies that are not cut', () => {
    const count = (detail: 'whole' | 'sliced') => fuelGeometry(square, detail).getIndex()!.count
    expect(count('whole')).toBeLessThan(count('sliced'))
  })
})
