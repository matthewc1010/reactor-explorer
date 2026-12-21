import { describe, expect, it } from 'vitest'
import { createLabelStore } from './labelStore'
import { showsTags } from './labels'
import { createTagView, trackTags, type StagePoint } from './tagView'

/** Enough of an element for the tag view. */
function fakeElement(offsetWidth = 80) {
  return { dataset: {} as Record<string, string>, style: { transform: '' }, offsetWidth }
}

describe('tag view', () => {
  it('shows a tag where it is placed, and hides it again', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.place('core', 10, 20.04, 500)
    expect(element.dataset.visible).toBe('true')
    expect(element.style.transform).toBe('translate(10.0px, 20.0px)')
    view.hide('core')
    expect(element.dataset.visible).toBe('false')
  })

  it('does not write tiny moves to the page', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.place('core', 10, 20, 500)
    element.style.transform = 'unchanged'
    view.place('core', 10.1, 20.1, 500)
    expect(element.style.transform).toBe('unchanged')
  })

  it('puts the name on the left of the dot near the right edge', () => {
    const view = createTagView()
    const element = fakeElement(80)
    view.set('pump', element as unknown as HTMLElement)
    view.place('pump', 400, 20, 450)
    expect(element.dataset.side).toBe('left')
    view.place('pump', 100, 20, 450)
    expect(element.dataset.side).toBe('right')
  })

  it('can still hide a tag whose element was handed over again while shown', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.place('core', 10, 20, 500)
    view.set('core', null)
    view.set('core', element as unknown as HTMLElement)
    view.hide('core')
    expect(element.dataset.visible).toBe('false')
  })

  it('forgets a tag whose element went away', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.set('core', null)
    view.place('core', 10, 20, 500)
    expect(element.dataset.visible).toBeUndefined()
  })
})

type FakeElement = ReturnType<typeof fakeElement>

/** A stage with two labelled parts and their tags, where every part is on screen. */
function stageWithTags() {
  const labels = createLabelStore<string>()
  labels.add({ id: 'core', name: 'Core', line: '' }, 'core')
  labels.add({ id: 'vessel', name: 'Vessel', line: '' }, 'vessel')
  const view = createTagView()
  const elements = { core: fakeElement(), vessel: fakeElement() }
  const hand = () => {
    for (const [id, element] of Object.entries(elements)) {
      view.set(id, element as unknown as HTMLElement)
    }
  }
  hand()
  const places: Readonly<Record<string, number>> = { core: 100, vessel: 200 }
  const point: StagePoint = { x: 0, y: 0 }
  const frame = (shift = 0) =>
    trackTags(
      labels,
      view,
      (id, out) => {
        out.x = places[id]! + shift
        out.y = 50
        return true
      },
      point,
      1000,
    )
  return { labels, view, elements, frame, hand }
}

const visible = (element: FakeElement) => element.dataset.visible === 'true'

describe('tags through label changes', () => {
  it('keep hiding and moving after many hovers and focuses', () => {
    const { labels, elements, frame, hand } = stageWithTags()
    for (let round = 0; round < 5; round++) {
      // The layer draws again on each change, and may hand its elements over again.
      labels.hover('core')
      hand()
      frame(round)
      expect(visible(elements.core)).toBe(false)
      expect(visible(elements.vessel)).toBe(true)
      expect(elements.vessel.style.transform).toBe(`translate(${200 + round}.0px, 50.0px)`)
      labels.leave('core')
      labels.focus('vessel')
      hand()
      frame(round)
      expect(visible(elements.core)).toBe(false)
      expect(visible(elements.vessel)).toBe(false)
      labels.focus(null)
      hand()
      frame(round + 0.5)
      expect(visible(elements.core)).toBe(true)
      expect(visible(elements.vessel)).toBe(true)
      expect(elements.core.style.transform).toBe(`translate(${100 + round}.5px, 50.0px)`)
    }
  })

  it('never show the tag of a part whose card is open, from the pointer or the list', () => {
    const { labels, elements, frame } = stageWithTags()
    labels.hover('vessel', 'list')
    frame()
    expect(visible(elements.vessel)).toBe(false)
    expect(visible(elements.core)).toBe(true)
  })

  it('hide a tag whose part leaves the stage', () => {
    const { labels, view, elements } = stageWithTags()
    const point: StagePoint = { x: 0, y: 0 }
    const onScreen = (id: string, out: StagePoint) => {
      out.x = 10
      out.y = 10
      return id === 'core'
    }
    trackTags(labels, view, onScreen, point, 1000)
    expect(visible(elements.core)).toBe(true)
    expect(visible(elements.vessel)).toBe(false)
  })

  it('are only drawn when labels are shown as tags', () => {
    expect(showsTags('tags')).toBe(true)
    expect(showsTags('hover')).toBe(false)
    expect(showsTags('none')).toBe(false)
  })
})
