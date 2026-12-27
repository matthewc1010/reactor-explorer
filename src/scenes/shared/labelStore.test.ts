import { describe, expect, it, vi } from 'vitest'
import { createLabelStore } from './labelStore'

const vessel = { id: 'vessel', name: 'Vessel', line: 'Holds the core.' }
const pump = { id: 'pump', name: 'Pump', line: 'Moves the coolant.' }

function storeWithParts() {
  const store = createLabelStore<string>()
  store.add(vessel, 'vessel target')
  store.add(pump, 'pump target')
  return store
}

describe('label store', () => {
  it('lists parts in the order they were added and finds their targets', () => {
    const store = storeWithParts()
    expect(store.getState().parts.map(({ id }) => id)).toEqual(['vessel', 'pump'])
    expect(store.target('pump')).toBe('pump target')
    expect(store.label('vessel')).toBe(vessel)
  })

  it('shows the hovered part first, and the focused part when nothing is hovered', () => {
    const store = storeWithParts()
    store.focus('vessel')
    expect(store.shown()).toBe('vessel')
    store.hover('pump')
    expect(store.shown()).toBe('pump')
    store.leave('pump')
    expect(store.shown()).toBe('vessel')
  })

  it('ignores the pointer while pointer cards are off, but not the list or focus', () => {
    const store = storeWithParts()
    store.hover('vessel')
    store.setPointerHover(false)
    expect(store.getState().hovered).toBeNull()
    store.hover('pump')
    expect(store.getState().hovered).toBeNull()
    store.hover('pump', 'list')
    expect(store.getState().hovered).toBe('pump')
    store.leave('pump')
    store.focus('vessel')
    expect(store.shown()).toBe('vessel')
    store.setPointerHover(true)
    store.hover('pump')
    expect(store.getState().hovered).toBe('pump')
  })

  it('only clears the hover of the part that is still hovered', () => {
    const store = storeWithParts()
    store.hover('vessel')
    store.hover('pump')
    store.leave('vessel')
    expect(store.getState().hovered).toBe('pump')
  })

  it('knows whether the hover came from the pointer or the list', () => {
    const store = storeWithParts()
    store.hover('pump')
    expect(store.getState().pointing).toBe(true)
    store.hover('vessel', 'list')
    expect(store.getState().pointing).toBe(false)
  })

  it('ignores parts it does not know', () => {
    const store = storeWithParts()
    store.hover('turbine')
    store.focus('turbine')
    expect(store.getState().hovered).toBeNull()
    expect(store.getState().focused).toBeNull()
  })

  it('lets go of a part that is removed', () => {
    const store = storeWithParts()
    store.hover('pump')
    store.focus('pump')
    store.remove('pump')
    expect(store.getState()).toMatchObject({ hovered: null, focused: null, pointing: false })
    expect(store.target('pump')).toBeUndefined()
  })

  it('remembers that a part was focused, so going back can be announced', () => {
    const store = storeWithParts()
    expect(store.getState().wasFocused).toBe(false)
    store.focus('vessel')
    store.focus(null)
    expect(store.getState()).toMatchObject({ focused: null, wasFocused: true })
  })

  it('tells listeners only when something changed, with a new state object', () => {
    const store = storeWithParts()
    const listener = vi.fn()
    store.subscribe(listener)
    const before = store.getState()
    store.hover('pump')
    store.hover('pump')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getState()).not.toBe(before)
  })

  it('stops telling a listener after it unsubscribes', () => {
    const store = storeWithParts()
    const listener = vi.fn()
    const stop = store.subscribe(listener)
    stop()
    store.focus('pump')
    expect(listener).not.toHaveBeenCalled()
  })
})
