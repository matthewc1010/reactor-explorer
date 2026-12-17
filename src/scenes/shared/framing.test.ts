import { describe, expect, it } from 'vitest'
import { cameraFor, fitDistance, type Subject } from './framing'

const subject: Subject = { centre: [0, 5, 0], width: 5, height: 12 }

describe('framing', () => {
  it('stands further back on a narrow screen', () => {
    expect(fitDistance(subject, 30, 0.3)).toBeGreaterThan(fitDistance(subject, 30, 1.6))
  })

  it('fits the full height on a wide screen', () => {
    const distance = fitDistance(subject, 30, 1.6)
    const visible = 2 * (distance - subject.width * 0.3) * Math.tan((15 * Math.PI) / 180)
    expect(visible).toBeGreaterThan(subject.height)
  })

  it('looks at the middle from the asked direction', () => {
    const [x, y, z, tx, ty, tz] = cameraFor(
      subject,
      { azimuth: Math.PI / 2, elevation: 0 },
      30,
      1.6,
    )
    expect(x).toBeGreaterThan(10)
    expect(y).toBeCloseTo(5)
    expect(z).toBeCloseTo(0)
    expect([tx, ty, tz]).toEqual([0, 5, 0])
  })
})
