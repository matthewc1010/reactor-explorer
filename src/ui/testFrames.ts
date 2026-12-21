import { vi } from 'vitest'

/**
 * For tests. Node has no animation frames, so this stands in for the browser and its clock. Call it
 * in `beforeEach`, and call `vi.unstubAllGlobals()` and `vi.restoreAllMocks()` in `afterEach`.
 */
export interface FakeFrames {
  /** Moves the clock on by `frameMs` and runs every frame callback booked so far. */
  runFrame(frameMs?: number): void
  /** Frame callbacks waiting to run. */
  readonly booked: () => number
  /** The fake clock, ms. */
  readonly nowMs: () => number
}

export function installFakeFrames({ startMs = 0, mockNow = false } = {}): FakeFrames {
  let booked = new Map<number, (nowMs: number) => void>()
  let nextId = 1
  let nowMs = startMs

  vi.stubGlobal('requestAnimationFrame', (callback: (nowMs: number) => void) => {
    booked.set(nextId, callback)
    return nextId++
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => booked.delete(id))
  if (mockNow) vi.spyOn(performance, 'now').mockImplementation(() => nowMs)

  return {
    runFrame(frameMs = 16) {
      nowMs += frameMs
      const callbacks = [...booked.values()]
      booked = new Map()
      for (const callback of callbacks) callback(nowMs)
    },
    booked: () => booked.size,
    nowMs: () => nowMs,
  }
}
