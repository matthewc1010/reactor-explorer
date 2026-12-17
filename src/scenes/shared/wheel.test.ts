import { describe, expect, it } from 'vitest'
import { wheelFactor, wheelZooms } from './wheel'

const notch = { deltaY: 100, deltaMode: 0, ctrlKey: false, metaKey: false }

describe('wheel', () => {
  it('leaves a plain scroll to the page', () => {
    expect(wheelZooms(notch, false)).toBe(false)
  })

  it('zooms with Ctrl, with Cmd, or after a click on the model', () => {
    expect(wheelZooms({ ...notch, ctrlKey: true }, false)).toBe(true)
    expect(wheelZooms({ ...notch, metaKey: true }, false)).toBe(true)
    expect(wheelZooms(notch, true)).toBe(true)
  })

  it('moves away when scrolling down and closer when scrolling up', () => {
    expect(wheelFactor(notch)).toBeGreaterThan(1)
    expect(wheelFactor({ ...notch, deltaY: -100 })).toBeLessThan(1)
  })

  it('never jumps far in one step', () => {
    expect(wheelFactor({ ...notch, deltaY: 5000, deltaMode: 1 })).toBeLessThan(1.3)
  })
})
