import { describe, expect, it } from 'vitest'
import { dragOwner } from './drag'

describe('dragOwner', () => {
  it('waits until the direction is clear', () => {
    expect(dragOwner(3, -4)).toBe('undecided')
  })

  it('gives up and down to the page, and sideways to the model', () => {
    expect(dragOwner(5, 30)).toBe('page')
    expect(dragOwner(-2, -30)).toBe('page')
    expect(dragOwner(-30, 10)).toBe('model')
  })
})
