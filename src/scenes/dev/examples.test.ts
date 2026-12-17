import { describe, expect, it } from 'vitest'
import { fuelCorners, guideSites } from '../shared/fuelSpec'
import { insideOpening } from '../shared/openings'
import {
  DRIVE_NARROWEST,
  rodBodyLength,
  rodOpening,
  rodReach,
  type RodSpec,
} from '../shared/rodSpec'
import type { Site } from '../shared/types'
import { insideBottomAt, insideTopAt } from '../shared/vesselSpec'
import { EXAMPLES, guideRadius, ROD_CLEARANCE, type KitExample } from './examples'

const examples = Object.entries(EXAMPLES) as [string, KitExample][]
/** Smallest gap allowed between parts that must not touch, in metres. */
const GAP = 0.05

/** Points around the outline of the wide part of one rod, in plan. */
function footprint(spec: RodSpec, [x, z]: Site): Site[] {
  const points: Site[] = []
  const circle = (radius: number) => {
    for (let i = 0; i < 32; i++) {
      const angle = (i / 32) * Math.PI * 2
      points.push([x + Math.cos(angle) * radius, z + Math.sin(angle) * radius])
    }
  }
  if (spec.kind !== 'blade') {
    circle(rodReach(spec))
    return points
  }
  // The thickest part of each wing is the band at its ends, 1.6 thicknesses across.
  const half = (spec.span * 1.01) / 2
  const side = spec.thickness * 0.8
  for (let i = 0; i <= 20; i++) {
    const along = -half + (2 * half * i) / 20
    for (const off of [-side, side]) {
      points.push([x + along, z + off], [x + off, z + along])
    }
  }
  circle(spec.thickness * 1.2 * (1 / Math.cos(Math.PI / 12)))
  return points
}

/** True when the point is inside the convex outline `corners` placed at `site`. */
function insidePolygon(corners: readonly Site[], [sx, sz]: Site, [px, pz]: Site): boolean {
  let sign = 0
  for (let i = 0; i < corners.length; i++) {
    const [ax, az] = corners[i]!
    const [bx, bz] = corners[(i + 1) % corners.length]!
    const cross = (bx - ax) * (pz - sz - az) - (bz - az) * (px - sx - ax)
    if (Math.abs(cross) < 1e-12) continue
    if (sign === 0) sign = Math.sign(cross)
    else if (Math.sign(cross) !== sign) return false
  }
  return true
}

const same = ([ax, az]: Site, [bx, bz]: Site) => Math.hypot(ax - bx, az - bz) < 1e-4

/** Lowest and highest points of the wide part of the rods, and of the far end of the shaft. */
function travelRange({ rod, fuelY, fuel, rodsFrom }: KitExample) {
  const body = rodBodyLength(rod)
  const whole = rod.length + rod.shaft
  const travel = fuel.height
  if (rodsFrom === 'top') {
    return {
      body: [fuelY, fuelY + travel + body] as const,
      shaftEnd: [fuelY + whole, fuelY + travel + whole] as const,
    }
  }
  return {
    body: [fuelY - body, fuelY + travel] as const,
    shaftEnd: [fuelY - whole, fuelY + travel - whole] as const,
  }
}

describe.each(examples)('kit example: %s', (_, example) => {
  const { vessel, rod, rodSites, drives, rodsFrom } = example
  const reach = rodReach(rod)
  const outermost = Math.max(...rodSites.map(([x, z]) => Math.hypot(x, z))) + reach
  const range = travelRange(example)
  const fitsDrive = drives !== undefined && reach < DRIVE_NARROWEST * drives.radius * 0.98

  it('keeps the rods inside the vessel at every position', () => {
    const [low, high] = range.body
    if (rodsFrom === 'top') {
      expect(low).toBeGreaterThan(insideBottomAt(vessel, outermost) + GAP)
      // A rod may rise out of the vessel only into its own drive.
      if (high > insideTopAt(vessel, outermost) - GAP) {
        expect(fitsDrive).toBe(true)
        expect(high).toBeLessThan(drives!.y + drives!.height)
      }
    } else {
      expect(high).toBeLessThan(insideTopAt(vessel, outermost) - GAP)
      if (low < insideBottomAt(vessel, outermost) + GAP) {
        expect(fitsDrive).toBe(true)
        expect(low).toBeGreaterThan(drives!.y - drives!.height)
      }
    }
  })

  it('keeps the rod shafts joined to their drives', () => {
    expect(drives).toBeDefined()
    const { y, height, stem } = drives!
    const [near, far] = range.shaftEnd
    for (const [x, z] of rodSites) {
      const r = Math.hypot(x, z)
      if (rodsFrom === 'top') {
        // The stem reaches through the head, so the shaft never shows in the wall.
        expect(y - stem).toBeLessThan(insideTopAt(vessel, r))
        expect(near).toBeGreaterThan(y - stem)
        expect(far).toBeLessThan(y + height)
      } else {
        expect(y + stem).toBeGreaterThan(insideBottomAt(vessel, r))
        expect(far).toBeLessThan(y + stem)
        expect(near).toBeGreaterThan(y - height)
      }
    }
  })

  it('puts no rod through a fuel assembly', () => {
    const corners = fuelCorners(example.fuel)
    for (const site of rodSites) {
      if (rod.kind === 'cluster') {
        // A cluster slides into the guide tubes of the assembly it stands on.
        expect(example.fuelSites.some((fuel) => same(fuel, site))).toBe(true)
        const guides = guideSites(example.fuel)
        for (const finger of rod.fingers) expect(guides.some((g) => same(g, finger))).toBe(true)
        continue
      }
      expect(example.fuelSites.some((fuel) => same(fuel, site))).toBe(false)
      for (const point of footprint(rod, site)) {
        for (const fuel of example.fuelSites) {
          expect(insidePolygon(corners, fuel, point)).toBe(false)
        }
      }
    }
  })

  it('gives every rod a hole through the plate it passes', () => {
    for (const site of rodSites) {
      const opening = rodOpening(rod, site, ROD_CLEARANCE)
      for (const point of footprint(rod, site)) expect(insideOpening(opening, point)).toBe(true)
    }
    expect(rodSites.length).toBeLessThanOrEqual(32)
  })

  it('makes guide tubes and channels wide enough for the rods', () => {
    if (rodsFrom === 'top') expect(guideRadius(example)).toBeGreaterThan(reach)
    if (example.rodChannels) {
      const { width } = example.fuel
      const wall = Math.max(0.006, width * 0.025)
      expect(reach).toBeLessThan(width / 2 - wall * 2.5)
    }
  })
})
