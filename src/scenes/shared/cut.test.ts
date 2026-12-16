import { describe, expect, it } from 'vitest'
import { cutDepth, cutFaces, keepOutsideCut, NO_CUT, sliceAt, type Cut } from './cut'
import type { Site } from './types'

const quarter: Cut = { centre: Math.PI / 4, sweep: Math.PI / 2 }
const corners: Site[] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
]

describe('cut', () => {
  it('measures depth from the nearest face of a quarter cut', () => {
    const faces = cutFaces(quarter)
    expect(cutDepth(faces, 2, 3)).toBeCloseTo(2)
    expect(cutDepth(faces, -1, 3)).toBeCloseTo(-1)
    expect(cutDepth(faces, -1, -4)).toBeCloseTo(-4)
  })

  it('handles wedges of more than half a turn', () => {
    const faces = cutFaces({ centre: Math.PI / 4, sweep: Math.PI * 1.5 })
    expect(cutDepth(faces, 2, 3)).toBeGreaterThan(0)
    expect(cutDepth(faces, 2, -3)).toBeGreaterThan(0)
    expect(cutDepth(faces, -2, -3)).toBeLessThan(0)
  })

  it('removes nothing without a cut', () => {
    expect(cutDepth(cutFaces(NO_CUT), 1, 1)).toBe(-Infinity)
    expect(sliceAt(NO_CUT, [0, 0], corners)).toBe('whole')
  })

  it('keeps sites on a face and drops sites in the wedge', () => {
    const sites: Site[] = [
      [0, 2],
      [1, 1],
      [-1, 1],
    ]
    expect(keepOutsideCut(sites, quarter)).toEqual([
      [0, 2],
      [-1, 1],
    ])
  })

  it('tells whole, sliced and removed parts apart', () => {
    expect(sliceAt(quarter, [-2, 2], corners)).toBe('whole')
    expect(sliceAt(quarter, [0, 2], corners)).toBe('sliced')
    expect(sliceAt(quarter, [0, 0], corners)).toBe('sliced')
    expect(sliceAt(quarter, [2, 2], corners)).toBe('removed')
    expect(sliceAt(quarter, [-0.6, 2], corners)).toBe('whole')
    expect(sliceAt(quarter, [-0.6, 2], corners, 0.2)).toBe('sliced')
  })
})
