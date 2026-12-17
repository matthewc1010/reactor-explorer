import { expect, test } from 'vitest'
import { createSheetGesture } from './sheetGesture'

/** Press at y = 100, move by `distance` and let go at 1000 ms. */
function press(distance: number, open: boolean) {
  const gesture = createSheetGesture()
  gesture.down(100)
  gesture.move(100 + distance)
  return { gesture, result: gesture.up(100 + distance, 1000, open) }
}

test.each([0, 4, 8, -8, 12, 14, -14])('a tap that moves %d px toggles the sheet', (distance) => {
  expect(press(distance, false).result).toBe(true)
  expect(press(distance, true).result).toBe(false)
})

test.each([16, 32, 200])('a drag of %d px goes the way it moved', (distance) => {
  for (const open of [true, false]) {
    expect(press(-distance, open).result).toBe(true)
    expect(press(distance, open).result).toBe(false)
  }
})

test.each([true, false])('a drag out and back keeps the sheet as it was: %s', (open) => {
  for (const turn of [-250, 250]) {
    const gesture = createSheetGesture()
    gesture.down(100)
    gesture.move(100 + turn)
    gesture.move(103)
    expect(gesture.up(103, 1000, open)).toBe(open)
    expect(gesture.acceptsClick(1001, false)).toBe(false)
  }
})

test('the click that belongs to a press is ignored', () => {
  expect(press(0, false).gesture.acceptsClick(1001, false)).toBe(false)
  expect(press(-80, false).gesture.acceptsClick(1001, false)).toBe(false)
})

test('a key press always counts, even straight after a drag', () => {
  expect(press(-80, false).gesture.acceptsClick(1001, true)).toBe(true)
})

test('a later click with no press, such as from a screen reader, counts', () => {
  expect(press(-80, false).gesture.acceptsClick(2000, false)).toBe(true)
  expect(createSheetGesture().acceptsClick(5, false)).toBe(true)
})

test('a cancelled press does nothing and leaves nothing behind', () => {
  const gesture = createSheetGesture()
  gesture.down(100)
  gesture.move(20)
  gesture.cancel()
  expect(gesture.move(0)).toBeNull()
  expect(gesture.up(0, 1000, false)).toBeNull()
  expect(gesture.acceptsClick(1001, false)).toBe(true)
})

test('the sheet follows the finger only after a small movement', () => {
  const gesture = createSheetGesture()
  expect(gesture.move(50)).toBeNull()
  gesture.down(100)
  expect(gesture.move(96)).toBeNull()
  expect(gesture.move(90)).toBe(-10)
  expect(gesture.move(99)).toBe(-1)
})
