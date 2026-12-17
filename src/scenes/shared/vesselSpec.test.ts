import { describe, expect, it } from 'vitest'
import type { Profile } from './profile'
import {
  bodyProfile,
  boltLayout,
  boltReach,
  headProfile,
  insideBottomAt,
  insideTopAt,
  outsideBottomAt,
  skirtProfile,
  skirtTop,
  type VesselSpec,
} from './vesselSpec'

/** Heights where the outline of a profile crosses the upright line at distance `r` from the axis. */
function crossings(profile: Profile, r: number): number[] {
  const points = profile.segments().flatMap((segment) => segment.points)
  const found: number[] = []
  for (let i = 1; i < points.length; i++) {
    const [r0, y0] = points[i - 1]!
    const [r1, y1] = points[i]!
    if ((r0 - r) * (r1 - r) > 0 || r0 === r1) continue
    found.push(y0 + ((y1 - y0) * (r - r0)) / (r1 - r0))
  }
  return found.sort((a, b) => a - b)
}

const domed: VesselSpec = {
  innerRadius: 2.75,
  wall: 0.18,
  liner: 0.03,
  height: 7.8,
  bottom: { shape: 'dome', depth: 2.3 },
  top: { shape: 'dome', depth: 1.9 },
  flange: { width: 0.28, height: 0.3, bolts: 52 },
  skirt: { radius: 2.35, bottomY: -5.6 },
}
const flatLid: VesselSpec = {
  innerRadius: 3.6,
  wall: 0.1,
  liner: 0.03,
  height: 4.4,
  bottom: { shape: 'dome', depth: 1.5 },
  top: { shape: 'flat', thickness: 0.55 },
  flange: { width: 0.3, height: 0.2, bolts: 60 },
  skirt: { radius: 3.2, bottomY: -3 },
}
const shallow: VesselSpec = {
  innerRadius: 2.3,
  wall: 0.25,
  liner: 0.035,
  height: 6,
  bottom: { shape: 'dome', depth: 1.1 },
  top: { shape: 'dome', depth: 1.2 },
  flange: { width: 0.4, height: 0.4, bolts: 40 },
  skirt: { radius: 1.6, bottomY: -3 },
}
const flatBottom: VesselSpec = {
  innerRadius: 3.1,
  wall: 0.6,
  liner: 0.04,
  height: 5.4,
  bottom: { shape: 'flat', thickness: 0.7 },
  top: { shape: 'flat', thickness: 0.7 },
  skirt: { radius: 2.8, bottomY: -2 },
}
const vessels = { domed, flatLid, shallow, flatBottom }

describe('vessel heads', () => {
  it.each(Object.entries(vessels))('%s: the head helpers follow the drawn outline', (_, spec) => {
    const body = bodyProfile(spec)
    for (const share of [0, 0.3, 0.6, 0.85]) {
      const r = spec.innerRadius * share
      const ys = crossings(body, r + 1e-6)
      // Lowest crossing is the outside of the bottom head. The inside is the next one up.
      expect(ys[0]).toBeCloseTo(outsideBottomAt(spec, r), 2)
      if (spec.bottom.shape === 'dome') {
        const inside = insideBottomAt(spec, r)
        // The lining lies on top of the steel, so the inside is a little higher than the steel.
        expect(inside).toBeGreaterThan(ys[1]! - 1e-6)
        expect(inside).toBeLessThan(ys[1]! + 0.1)
      }
    }
  })

  it.each(Object.entries(vessels))('%s: the top of the inside is below the head', (_, spec) => {
    const head = headProfile(spec)!
    for (const share of [0, 0.4, 0.8]) {
      const r = spec.innerRadius * share
      const ys = crossings(head, r + 1e-6)
      expect(insideTopAt(spec, r)).toBeLessThanOrEqual(ys[0]! + 1e-6)
    }
  })
})

describe('vessel stand', () => {
  it.each(Object.entries(vessels))('%s: the stand ends inside the wall of the head', (_, spec) => {
    const { radius } = spec.skirt!
    const top = skirtTop(spec)
    const thickness = Math.max(0.08, spec.wall * 0.45)
    // It must be welded into the head on the outside...
    expect(top).toBeGreaterThan(outsideBottomAt(spec, radius + thickness))
    // ...and must not show on the inside.
    expect(top).toBeLessThan(insideBottomAt(spec, radius))
    // Check against the drawn outlines too.
    const wall = crossings(bodyProfile(spec), radius)
    const skirt = crossings(skirtProfile(spec)!, radius + 1e-4)
    expect(Math.max(...skirt)).toBeLessThan(wall[1]!)
  })
})

describe('bolted joint', () => {
  it.each(Object.entries(vessels).filter(([, spec]) => spec.flange))(
    '%s: the nuts sit on the top surface and the studs end inside the flange',
    (_, spec) => {
      const layout = boltLayout(spec)!
      const reach = boltReach(layout)
      const head = headProfile(spec)!
      const nutCorner = layout.radius * 1.75 * (2 / Math.sqrt(3))
      // The surface under the whole nut is flat and at the height the nut sits on.
      for (const r of [layout.circle - nutCorner, layout.circle, layout.circle + nutCorner]) {
        const ys = crossings(head, r)
        expect(Math.max(...ys) - spec.height).toBeCloseTo(layout.above, 2)
      }
      // Below the joint, the stud stays inside the body flange.
      const underside = Math.min(...crossings(bodyProfile(spec), layout.circle))
      expect(spec.height + reach.bottom).toBeGreaterThan(underside + 0.02)
      for (const r of [layout.circle - layout.radius, layout.circle + layout.radius]) {
        expect(spec.height + reach.bottom).toBeGreaterThan(
          Math.min(...crossings(bodyProfile(spec), r)),
        )
      }
    },
  )

  it('has no bolts on a welded vessel', () => {
    expect(boltLayout(flatBottom)).toBeNull()
  })
})
