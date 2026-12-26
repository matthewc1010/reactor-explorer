import { expect, test } from 'vitest'
import { createSimulationStore, DEFAULT_VIEW } from '../store/simulation'
import { applyStartView, DESKTOP_QUERY, isDesktopScreen } from './startView'

test('a phone-sized screen starts in low graphics and keeps the labels', () => {
  const store = createSimulationStore()
  applyStartView(store, false)
  expect(store.getState().view).toEqual({ ...DEFAULT_VIEW, lowGraphics: true })
})

test('a desktop screen keeps the normal view', () => {
  const store = createSimulationStore()
  applyStartView(store, true)
  expect(store.getState().view).toEqual(DEFAULT_VIEW)
})

test('the user can turn low graphics off after the start, and it stays off', () => {
  const store = createSimulationStore()
  applyStartView(store, false)
  store.getState().setView({ lowGraphics: false })
  // A change of reactor does not set it again: the view stays the same across reactors.
  store.getState().load('pwr', {})
  expect(store.getState().view.lowGraphics).toBe(false)
})

test('the query is the layout breakpoint, and with no screen the page counts as a desktop', () => {
  expect(DESKTOP_QUERY).toBe('(min-width: 64rem)')
  expect(isDesktopScreen()).toBe(true)
})
