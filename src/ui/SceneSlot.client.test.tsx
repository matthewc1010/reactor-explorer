import type { ComponentType } from 'react'
import { lazy, startTransition } from 'react'
import { expect, test } from 'vitest'
import { SceneSlot } from './SceneSlot'
import { createTestRoot, waitFor } from './testRenderer'

const WAITING = 'Waiting for the scene'
const FAILED = 'The scene could not start.'
/** A lazy scene that loads only when the test says so. */
function slowScene(name: string) {
  const gate: { open: () => void } = { open: () => {} }
  const loaded = new Promise<void>((resolve) => (gate.open = resolve))
  const Scene = lazy(async () => {
    await loaded
    return { default: () => <div data-scene={name} /> }
  })
  return { Scene, open: () => gate.open() }
}

const slot = (scene: ComponentType, resetKey: string) => (
  <SceneSlot scene={scene} placeholderText={WAITING} failedText={FAILED} resetKey={resetKey} />
)

test('a move to a reactor whose scene is still loading never keeps the old scene on screen', async () => {
  const a = slowScene('a')
  const b = slowScene('b')
  const root = createTestRoot()
  const shows = (text: string) => root.html().includes(text)
  try {
    root.render(slot(a.Scene, 'a'))
    a.open()
    await waitFor(() => shows('data-scene="a"'))
    expect(root.html()).toContain('data-scene="a"')

    // The router moves between pages inside a transition, which keeps an old screen if it can.
    // Scene b never loads in this step, so without a new boundary the old scene would stay.
    startTransition(() => root.render(slot(b.Scene, 'b')))
    await waitFor(() => shows(WAITING))
    expect(root.html()).not.toContain('data-scene="a"')
    expect(root.html()).toContain(WAITING)

    b.open()
    await waitFor(() => shows('data-scene="b"'))
    expect(root.html()).toContain('data-scene="b"')
    expect(root.html()).not.toContain(WAITING)
  } finally {
    root.unmount()
  }
})

test('a scene that throws shows the failure sentence, and a new reactor starts afresh', async () => {
  const Broken = lazy(async () => ({
    default: (): never => {
      throw new Error('WebGL is not available')
    },
  }))
  const good = slowScene('good')
  const root = createTestRoot()
  const shows = (text: string) => root.html().includes(text)
  try {
    root.render(slot(Broken, 'a'))
    await waitFor(() => shows(FAILED))
    expect(root.html()).toContain(FAILED)

    good.open()
    startTransition(() => root.render(slot(good.Scene, 'b')))
    await waitFor(() => shows('data-scene="good"'))
    expect(root.html()).toContain('data-scene="good"')
    expect(root.html()).not.toContain(FAILED)
  } finally {
    root.unmount()
  }
})
