import { expect, test } from 'vitest'
import { heatColour } from './theme'

function at(position: number): number[] {
  const out: [number, number, number] = [-1, -1, -1]
  heatColour(position, out)
  return out
}

test('the heat scale clamps outside 0 to 1', () => {
  expect(at(-5)).toEqual(at(0))
  expect(at(5)).toEqual(at(1))
})

test('the heat scale goes from blue to a bright warm colour', () => {
  const [coldRed, , coldBlue] = at(0)
  const [hotRed, , hotBlue] = at(1)
  expect(coldBlue!).toBeGreaterThan(coldRed!)
  expect(hotRed!).toBeGreaterThan(hotBlue!)
})

test('every colour on the scale is valid', () => {
  for (let i = 0; i <= 100; i++) {
    for (const channel of at(i / 100)) {
      expect(channel).toBeGreaterThanOrEqual(0)
      expect(channel).toBeLessThanOrEqual(1)
    }
  }
})
