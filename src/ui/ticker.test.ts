import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { type FakeFrames, installFakeFrames } from './testFrames'
import { subscribeToTicker } from './ticker'

let frames: FakeFrames
const runFrame = () => frames.runFrame()

beforeEach(() => {
  frames = installFakeFrames()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('everything shares one loop, which stops when the last one leaves', () => {
  const first = vi.fn()
  const second = vi.fn()
  const leaveFirst = subscribeToTicker(first)
  const leaveSecond = subscribeToTicker(second)
  runFrame()
  expect(frames.booked()).toBe(1)
  leaveFirst()
  runFrame()
  expect(first).toHaveBeenCalledTimes(1)
  expect(second).toHaveBeenCalledTimes(2)
  leaveSecond()
  expect(frames.booked()).toBe(0)
})

test('a slower listener runs less often', () => {
  const run = vi.fn()
  const leave = subscribeToTicker(run, 100)
  for (let i = 0; i < 60; i++) runFrame()
  leave()
  expect(run.mock.calls.length).toBeGreaterThanOrEqual(9)
  expect(run.mock.calls.length).toBeLessThanOrEqual(11)
})

test('a listener that fails does not stop the others, and is reported once', () => {
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const run = vi.fn()
  const leaveBad = subscribeToTicker(() => {
    throw new Error('broken')
  })
  const leave = subscribeToTicker(run)
  for (let i = 0; i < 5; i++) runFrame()
  expect(run).toHaveBeenCalledTimes(5)
  expect(report).toHaveBeenCalledTimes(1)
  leaveBad()
  leave()
})

test('leaving during a tick does not leave a second loop behind', () => {
  const leaveEarly = subscribeToTicker(() => leaveEarly())
  runFrame()
  expect(frames.booked()).toBe(0)
  const run = vi.fn()
  const leave = subscribeToTicker(run)
  for (let i = 0; i < 5; i++) runFrame()
  expect(run).toHaveBeenCalledTimes(5)
  leave()
})
