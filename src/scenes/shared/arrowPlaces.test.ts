import { describe, expect, it } from 'vitest'
import { arrowPlaces } from './arrowPlaces'

describe('arrowPlaces', () => {
  it('spaces arrows evenly inside each span', () => {
    expect(arrowPlaces([[1, 5]], 2)).toEqual([2, 4])
  })

  it('puts at least one arrow in a short span, and none between spans', () => {
    const places = arrowPlaces(
      [
        [0, 0.5],
        [8, 10],
      ],
      2,
    )
    expect(places).toEqual([0.25, 9])
  })
})
