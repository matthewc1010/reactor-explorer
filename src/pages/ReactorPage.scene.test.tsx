import type { ReactNode } from 'react'
import { lazy } from 'react'
import { renderToString } from 'react-dom/server'
import { prerender } from 'react-dom/static'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { findPage } from '../data/catalog'
import type { ReactorId } from '../data/types'
import type { ReactorScene } from '../scenes/registry'
import { REACTOR_PAGE, SIMULATION, buildPhase } from '../ui/text'
import { ReactorPage } from './ReactorPage'

// A fake registry, so these tests do not depend on any real scene.
const fake = vi.hoisted(() => ({ scenes: {} as Partial<Record<ReactorId, ReactorScene>> }))
vi.mock('../scenes/registry', () => ({
  getReactorScene: (id: ReactorId) => fake.scenes[id] ?? null,
}))

const FakeScene: ReactorScene = lazy(async () => ({
  default: () => <div data-fake-scene="yes" />,
}))
const BrokenScene: ReactorScene = lazy(async () => ({
  default: (): ReactNode => {
    throw new Error('WebGL is not available')
  },
}))

afterEach(() => {
  fake.scenes = {}
})

const page = (address: string) => (
  <MemoryRouter initialEntries={[address]}>
    <Routes>
      <Route path="/reactor/:pageId" element={<ReactorPage />} />
    </Routes>
  </MemoryRouter>
)

async function renderLoaded(address: string): Promise<string> {
  const { prelude } = await prerender(page(address), { onError: () => {} })
  return new Response(prelude).text()
}

test('the page shows the scene from the registry, with the placeholder while it loads', async () => {
  fake.scenes = { pwr: FakeScene }
  const loading = renderToString(page('/reactor/pwr'))
  expect(loading).toContain(REACTOR_PAGE.canvasLoading)
  expect(loading).not.toContain('data-fake-scene')

  const loaded = await renderLoaded('/reactor/pwr')
  expect(loaded).toContain('data-fake-scene="yes"')
  expect(loaded).not.toContain(REACTOR_PAGE.canvasLoading)
  expect(loaded).toContain(SIMULATION.reset)
})

test('a reactor with no scene keeps the placeholder that says when it comes', async () => {
  fake.scenes = { pwr: FakeScene }
  const html = await renderLoaded('/reactor/bwr')
  expect(html).toContain(REACTOR_PAGE.canvasSoon(buildPhase(findPage('bwr')!)))
  expect(html).not.toContain('data-fake-scene')
})

test('each variant of the floating page gets its own scene', async () => {
  fake.scenes = { 'floating-lfr': FakeScene }
  expect(await renderLoaded('/reactor/floating?variant=floating-lfr')).toContain('data-fake-scene')
  expect(await renderLoaded('/reactor/floating')).not.toContain('data-fake-scene')
})

test('a scene that throws leaves the placeholder and the controls in place', async () => {
  fake.scenes = { pwr: BrokenScene }
  const html = await renderLoaded('/reactor/pwr')
  expect(html).toContain('<svg')
  expect(html).not.toContain('data-fake-scene')
  expect(html).toContain(SIMULATION.reset)
  expect(html).toContain('SCRAM')
})
