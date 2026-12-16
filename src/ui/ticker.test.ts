import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { subscribeToTicker } from './ticker'

/** Node has no animation frames, so this stands in for the browser. */
let booked = new Map<number, (nowMs: number) => void>()
let nextId = 1
let nowMs = 0

function runFrame() {
  nowMs += 16
  const callbacks = [...booked.values()]
  booked = new Map()
  for (const callback of callbacks) callback(nowMs)
}

beforeEach(() => {
  booked = new Map()
  vi.stubGlobal('requestAnimationFrame', (callback: (nowMs: number) => void) => {
    booked.set(nextId, callback)
    return nextId++
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => booked.delete(id))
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
  expect(booked.size).toBe(1)
  leaveFirst()
  runFrame()
  expect(first).toHaveBeenCalledTimes(1)
  expect(second).toHaveBeenCalledTimes(2)
  leaveSecond()
  expect(booked.size).toBe(0)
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
  expect(booked.size).toBe(0)
  const run = vi.fn()
  const leave = subscribeToTicker(run)
  for (let i = 0; i < 5; i++) runFrame()
  expect(run).toHaveBeenCalledTimes(5)
  leave()
})
