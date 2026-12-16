import { beforeEach, expect, test, vi } from 'vitest'
import { createSliderGesture } from './sliderGesture'

const output = { show: vi.fn(), send: vi.fn() }
beforeEach(() => vi.clearAllMocks())

/** A finger lands at (100, 100), and the browser moves the slider to it at once. */
function land() {
  const gesture = createSliderGesture()
  gesture.down(1, 100, 100)
  gesture.input(95, output)
  return gesture
}

test('a touch that turns into a scroll never changes the reactor', () => {
  const gesture = land()
  gesture.move(1, 103, 92, output)
  gesture.move(1, 106, 80, output)
  gesture.cancel(1, output)
  expect(output.send).toHaveBeenCalledTimes(0)
  expect(output.show.mock.calls).toEqual([[95], [null]])
})

test('a tap sends its value once, when the finger lifts', () => {
  const gesture = land()
  expect(output.send).toHaveBeenCalledTimes(0)
  gesture.up(1, output)
  expect(output.send.mock.calls).toEqual([[95]])
  expect(output.show).toHaveBeenLastCalledWith(null)
})

test('a sideways drag sends the waiting value and then every new one', () => {
  const gesture = land()
  gesture.move(1, 108, 100, output)
  expect(output.send).toHaveBeenCalledTimes(0)
  gesture.move(1, 112, 101, output)
  gesture.input(97, output)
  gesture.input(99, output)
  gesture.up(1, output)
  expect(output.send.mock.calls).toEqual([[95], [97], [99]])
})

test('a slanted movement stays undecided', () => {
  const gesture = land()
  gesture.move(1, 114, 112, output)
  expect(output.send).toHaveBeenCalledTimes(0)
})

test('a touch that never moved the slider sends nothing', () => {
  const gesture = createSliderGesture()
  gesture.down(1, 100, 100)
  gesture.move(1, 150, 100, output)
  gesture.up(1, output)
  expect(output.send).toHaveBeenCalledTimes(0)
})

test('a second finger does not decide for the first', () => {
  const gesture = land()
  gesture.down(2, 300, 100)
  gesture.move(2, 400, 100, output)
  gesture.up(2, output)
  expect(output.send).toHaveBeenCalledTimes(0)
  gesture.cancel(1, output)
  expect(output.send).toHaveBeenCalledTimes(0)
})

test('mouse and keyboard changes are sent at once, also after a cancelled touch', () => {
  const gesture = land()
  gesture.cancel(1, output)
  gesture.input(50, output)
  expect(output.send.mock.calls).toEqual([[50]])
})
