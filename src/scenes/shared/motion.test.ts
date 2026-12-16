import { describe, expect, it } from 'vitest'
import { advance, coast } from './motion'

describe('advance', () => {
  it('stops at zero speed', () => {
    expect(advance(3, 0, 0.016, 20)).toBe(3)
  })

  it('moves no further than one step when the speed changes', () => {
    let position = 5
    for (const speed of [1, 4, 0, 2, 0.1]) {
      const next = advance(position, speed, 0.016, 20)
      expect(next - position).toBeCloseTo(speed * 0.016)
      position = next
    }
  })

  it('repeats, and does not leap after a hidden tab', () => {
    expect(advance(19.95, 1, 0.1, 20)).toBeCloseTo(0.05)
    expect(advance(0, 2, 60, 20)).toBeCloseTo(0.2)
  })
})

describe('coast', () => {
  it('runs down more slowly than it spins up', () => {
    const up = coast(0, 1, 0.1, 2, 8)
    const down = 1 - coast(1, 0, 0.1, 2, 8)
    expect(up).toBeGreaterThan(down)
    expect(down).toBeGreaterThan(0)
  })

  it('comes to a full stop', () => {
    let speed = 1
    for (let t = 0; t < 90; t += 0.1) speed = coast(speed, 0, 0.1, 2, 8)
    expect(speed).toBe(0)
  })
})
