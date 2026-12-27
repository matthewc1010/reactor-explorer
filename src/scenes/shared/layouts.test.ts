import { describe, expect, it } from 'vitest'
import { everyNth, hexSites, ringSites, rowSites, squareSites } from './layouts'

describe('layouts', () => {
  it('fills a circle with a square grid', () => {
    const sites = squareSites(5, 1, 2.3)
    expect(sites).toHaveLength(21)
    expect(sites).toContainEqual([0, 0])
  })

  it('builds a square core from its row lengths', () => {
    const sites = rowSites([1, 3, 1], 2)
    expect(sites).toHaveLength(5)
    expect(sites).toContainEqual([0, 0])
    expect(sites).toContainEqual([-2, 0])
    expect(sites).toContainEqual([0, -2])
    expect(sites).toContainEqual([0, 2])
  })

  it('counts full hexagons', () => {
    expect(hexSites(0, 1)).toHaveLength(1)
    expect(hexSites(3, 1)).toHaveLength(37)
  })

  it('keeps hexagonal neighbours one pitch apart', () => {
    const [first, ...rest] = hexSites(2, 0.5)
    const nearest = Math.min(...rest.map(([x, z]) => Math.hypot(x - first![0], z - first![1])))
    expect(nearest).toBeCloseTo(0.5)
  })

  it('places rings at their radius', () => {
    const sites = ringSites([
      { count: 1, radius: 0 },
      { count: 6, radius: 2 },
    ])
    expect(sites).toHaveLength(7)
    expect(Math.hypot(...sites[3]!)).toBeCloseTo(2)
  })

  it('picks every second place', () => {
    expect(everyNth(squareSites(5, 0.3, 10), 0.3, 2)).toHaveLength(9)
  })
})
