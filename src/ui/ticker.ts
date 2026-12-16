import { useEffectEvent, useLayoutEffect } from 'react'

interface Listener {
  readonly run: () => void
  readonly everyMs: number
  lastMs: number
  failed: boolean
}

const listeners = new Set<Listener>()
let frame = 0

function tick(nowMs: number) {
  // Book the next frame first. Then a listener that fails cannot stop the loop, and one that leaves last
  // can still cancel it.
  frame = requestAnimationFrame(tick)
  for (const listener of listeners) {
    // A little early is fine. Without the margin, 100 ms would often become 117 ms.
    if (nowMs - listener.lastMs < listener.everyMs - 4) continue
    listener.lastMs = nowMs
    try {
      listener.run()
    } catch (error) {
      // Once is enough. The same fault would come back on every frame.
      if (!listener.failed) console.error(error)
      listener.failed = true
    }
  }
}

/**
 * Run a function on every frame, or at most every `everyMs`. Everything shares one animation frame
 * loop, which stops when nothing uses it and while the tab is hidden.
 */
export function subscribeToTicker(run: () => void, everyMs = 0): () => void {
  const listener: Listener = { run, everyMs, lastMs: 0, failed: false }
  listeners.add(listener)
  if (listeners.size === 1) frame = requestAnimationFrame(tick)
  return () => {
    if (listeners.delete(listener) && listeners.size === 0) cancelAnimationFrame(frame)
  }
}

/** Calls `run` before the first paint and then from the shared loop. Use it to write to the DOM directly. */
export function useTicker(run: () => void, everyMs = 0): void {
  const onTick = useEffectEvent(run)
  useLayoutEffect(() => {
    onTick()
    return subscribeToTicker(() => onTick(), everyMs)
  }, [everyMs])
}
