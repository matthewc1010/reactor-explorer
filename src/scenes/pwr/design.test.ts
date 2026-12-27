import { describe, expect, it } from 'vitest'
import { rodBodyLength, vesselBottom, vesselTop, type Site } from '../shared'
import { cutDepth, cutFaces } from '../shared/cut'
import {
  BARREL,
  CONTROL_SITES,
  CORE_RADIUS,
  CUT,
  DRIVES,
  FUEL,
  FUEL_SITES,
  FUEL_TOP,
  FUEL_Y,
  GUIDE_RADIUS,
  GUIDE_SITES,
  LOWER_CORE_PLATE,
  NOZZLES,
  PITCH,
  ROD,
  ROD_OPENINGS,
  ROD_SITES,
  SEEN_CONTROL_SITES,
  SEEN_SHUTDOWN_SITES,
  SHUTDOWN_SITES,
  SUPPORT_COLUMN_RADIUS,
  SUPPORT_COLUMN_SITES,
  UPPER_CORE_PLATE,
  UPPER_SUPPORT,
  VESSEL,
  WHOLE,
} from './design'

const faces = cutFaces(CUT)
const distance = ([ax, az]: Site, [bx, bz]: Site) => Math.hypot(ax - bx, az - bz)
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

describe('PWR core layout', () => {
  it('has the usual 193 square assemblies, 15 across', () => {
    expect(FUEL_SITES).toHaveLength(193)
    const across = new Set(FUEL_SITES.map(([x]) => Math.round(x / PITCH)))
    expect(across.size).toBe(15)
    expect(FUEL.shape).toBe('square')
  })

  it('has 53 rod clusters in two banks that share no place', () => {
    expect(ROD_SITES).toHaveLength(53)
    expect(CONTROL_SITES.length + SHUTDOWN_SITES.length).toBe(53)
    for (const site of ROD_SITES) expect(FUEL_SITES).toContain(site)
    for (const site of CONTROL_SITES) expect(SHUTDOWN_SITES).not.toContain(site)
  })

  it('draws rods of both banks, and only those on a cut face', () => {
    expect(SEEN_CONTROL_SITES.length).toBeGreaterThan(0)
    expect(SEEN_SHUTDOWN_SITES.length).toBeGreaterThan(0)
    for (const [x, z] of [...SEEN_CONTROL_SITES, ...SEEN_SHUTDOWN_SITES]) {
      expect(Math.abs(cutDepth(faces, x, z))).toBeLessThan(1e-4)
    }
    // A plate can open at most 32 large holes.
    expect(ROD_OPENINGS.length).toBeLessThanOrEqual(32)
  })

  it('fits the core inside the barrel, with room for the baffle', () => {
    expect(CORE_RADIUS + 0.05).toBeLessThan(BARREL.innerRadius)
  })
})

describe('PWR heights', () => {
  it('stands the fuel on the lower core plate, below the upper core plate', () => {
    const bottomFitting = FUEL_Y - (FUEL.fitting ?? 0.22)
    expect(bottomFitting).toBeGreaterThanOrEqual(LOWER_CORE_PLATE.y + LOWER_CORE_PLATE.thickness)
    expect(FUEL_TOP + (FUEL.fitting ?? 0.22)).toBeLessThan(UPPER_CORE_PLATE.y)
  })

  it('keeps the internals inside the vessel, below the joint', () => {
    expect(BARREL.topY).toBeLessThan(VESSEL.height)
    expect(UPPER_SUPPORT.y + UPPER_SUPPORT.thickness).toBeLessThan(BARREL.topY)
  })

  it('keeps a withdrawn rod cluster below the top of the upper support plate', () => {
    const top = FUEL_Y + FUEL.height + rodBodyLength(ROD)
    expect(top).toBeLessThanOrEqual(UPPER_SUPPORT.y + UPPER_SUPPORT.thickness + 0.05)
  })

  it('keeps each drive shaft inside its drive, whether the rods are in or out', () => {
    const shaftTop = FUEL_Y + ROD.length + ROD.shaft
    expect(shaftTop).toBeGreaterThan(DRIVES.y - DRIVES.stem)
    expect(shaftTop + FUEL.height).toBeLessThan(DRIVES.y + DRIVES.height)
  })

  it('frames the whole model, from the bottom of the vessel to the top of the drives', () => {
    const low = WHOLE.centre[1] - WHOLE.height / 2
    const high = WHOLE.centre[1] + WHOLE.height / 2
    expect(low).toBeLessThanOrEqual(vesselBottom(VESSEL) + 1e-9)
    expect(high).toBeGreaterThanOrEqual(DRIVES.y + DRIVES.height - 1e-9)
    expect(DRIVES.y).toBeGreaterThan(vesselTop(VESSEL))
  })
})

describe('PWR nozzles and upper internals', () => {
  it('has a hot and a cold nozzle for each of four loops, all clear of the cut', () => {
    expect(NOZZLES.filter(({ role }) => role === 'outlet')).toHaveLength(4)
    expect(NOZZLES.filter(({ role }) => role === 'inlet')).toHaveLength(4)
    const outer = VESSEL.innerRadius + VESSEL.wall
    for (const { angle, radius } of NOZZLES) {
      // The whole width of the nozzle stays out of the removed quarter.
      const half = Math.asin((radius * 1.6) / outer)
      expect(turn(angle, CUT.centre)).toBeGreaterThan(CUT.sweep / 2 + half)
    }
  })

  it('makes the guide tubes wide enough for a rod cluster, without touching each other', () => {
    const posts = [
      ...GUIDE_SITES.map((site) => ({ site, radius: GUIDE_RADIUS })),
      ...SUPPORT_COLUMN_SITES.map((site) => ({ site, radius: SUPPORT_COLUMN_RADIUS })),
    ]
    for (let i = 0; i < posts.length; i++) {
      for (let j = i + 1; j < posts.length; j++) {
        const a = posts[i]!
        const b = posts[j]!
        expect(distance(a.site, b.site)).toBeGreaterThan(a.radius + b.radius)
      }
    }
  })

  it('keeps every guide tube and column out of the cut', () => {
    for (const [x, z] of GUIDE_SITES) expect(cutDepth(faces, x, z)).toBeLessThan(-GUIDE_RADIUS)
    for (const [x, z] of SUPPORT_COLUMN_SITES) {
      expect(cutDepth(faces, x, z)).toBeLessThan(-SUPPORT_COLUMN_RADIUS)
    }
  })
})
