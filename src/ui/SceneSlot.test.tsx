import type { ReactNode } from 'react'
import { lazy } from 'react'
import { renderToString } from 'react-dom/server'
import { prerender } from 'react-dom/static'
import { expect, test } from 'vitest'
import { SceneErrorBoundary, SceneSlot } from './SceneSlot'

const WAITING = 'Waiting for the scene'
const FAILED = 'The scene could not start.'

const FakeScene = lazy(async () => ({ default: () => <div data-fake-scene="yes" /> }))
const BrokenScene = lazy(async () => ({
  default: (): ReactNode => {
    throw new Error('WebGL is not available')
  },
}))

const slot = (scene: Parameters<typeof SceneSlot>[0]['scene'], resetKey = 'pwr') => (
  <SceneSlot scene={scene} placeholderText={WAITING} failedText={FAILED} resetKey={resetKey} />
)

/** Renders on the server and waits for every lazy part to load. */
async function renderLoaded(node: ReactNode): Promise<string> {
  const { prelude } = await prerender(node, { onError: () => {} })
  return new Response(prelude).text()
}

test('with no scene, the slot shows the placeholder and its text', () => {
  const html = renderToString(slot(null))
  expect(html).toContain(WAITING)
  expect(html).toContain('<svg')
})

test('while the scene loads, the placeholder is the fallback', () => {
  const html = renderToString(slot(FakeScene))
  expect(html).toContain(WAITING)
  expect(html).not.toContain('data-fake-scene')
})

test('once loaded, the scene fills the slot in place of the placeholder', async () => {
  const html = await renderLoaded(slot(FakeScene))
  expect(html).toContain('data-fake-scene="yes"')
  expect(html).not.toContain(WAITING)
  expect(html).not.toContain(FAILED)
})

test('a scene that throws never leaves the slot blank', async () => {
  // A server render has no error boundaries, so it keeps the loading placeholder.
  const html = await renderLoaded(slot(BrokenScene))
  expect(html).toContain('<svg')
  expect(html).not.toContain('data-fake-scene')
})

test('a caught failure shows the placeholder with the failure sentence', () => {
  const element = SceneSlot({
    scene: BrokenScene,
    placeholderText: WAITING,
    failedText: FAILED,
    resetKey: 'pwr',
  })
  expect(element.type).toBe(SceneErrorBoundary)
  const props = element.props as ConstructorParameters<typeof SceneErrorBoundary>[0]
  const boundary = new SceneErrorBoundary(props)
  expect(renderToString(<>{boundary.render()}</>)).not.toContain(FAILED)

  boundary.state = { ...boundary.state, ...SceneErrorBoundary.getDerivedStateFromError() }
  const html = renderToString(<>{boundary.render()}</>)
  expect(html).toContain(FAILED)
  expect(html).toContain('<svg')
})

test('a failure is cleared when the reactor changes, and kept while it stays the same', () => {
  const props = { resetKey: 'pwr', fallback: null, children: null }
  const failed = { failed: true, key: 'pwr' }
  expect(SceneErrorBoundary.getDerivedStateFromProps(props, failed)).toBeNull()
  expect(
    SceneErrorBoundary.getDerivedStateFromProps({ ...props, resetKey: 'bwr' }, failed),
  ).toEqual({ failed: false, key: 'bwr' })
})
