import { expect, test } from 'vitest'
import { nowMark } from './nowMark'
import { CONTROLS } from './text'

test('no mark before the real value is known', () => {
  expect(nowMark(undefined, 50, 1, 0)).toBeNull()
  expect(nowMark(Number.NaN, 50, 1, 0)).toBeNull()
})

test('no mark once the real value is within half a step of the slider', () => {
  expect(nowMark(50, 50, 1, 0)).toBeNull()
  expect(nowMark(50.5, 50, 1, 0)).toBeNull()
  expect(nowMark(797.6, 800, 5, 0)).toBeNull()
})

test('a mark with the real value while it is still on its way', () => {
  expect(nowMark(62.4, 50, 1, 0)).toBe(`${CONTROLS.actual} 62`)
  expect(nowMark(780, 800, 5, 0)).toBe(`${CONTROLS.actual} 780`)
  expect(nowMark(286.25, 290, 0.5, 1)).toBe(`${CONTROLS.actual} 286.3`)
})
