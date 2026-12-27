import { describe, expect, it } from 'vitest'
import { outerEdges } from './baffle'
import { rowSites } from './layouts'

describe('baffle', () => {
  it('finds the four outer edges of a single place', () => {
    expect(outerEdges([[0, 0]], 1)).toHaveLength(4)
  })

  it('follows the steps of a core and leaves out edges between places', () => {
    // A plus sign of five places has twelve outer edges.
    const edges = outerEdges(rowSites([1, 3, 1], 0.5), 0.5)
    expect(edges).toHaveLength(12)
    for (const { at, out } of edges) {
      expect(Math.hypot(at[0], at[1])).toBeGreaterThan(0.2)
      expect(Math.abs(out[0]) + Math.abs(out[1])).toBe(1)
    }
  })
})
