import { describe, expect, it } from 'vitest'
import { createTagView } from './tagView'

/** Enough of an element for the tag view. */
function fakeElement() {
  return { dataset: {} as Record<string, string>, style: { transform: '' } }
}

describe('tag view', () => {
  it('shows a tag where it is placed, and hides it again', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.place('core', 10, 20.04)
    expect(element.dataset.visible).toBe('true')
    expect(element.style.transform).toBe('translate(10.0px, 20.0px)')
    view.hide('core')
    expect(element.dataset.visible).toBe('false')
  })

  it('does not write tiny moves to the page', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.place('core', 10, 20)
    element.style.transform = 'unchanged'
    view.place('core', 10.1, 20.1)
    expect(element.style.transform).toBe('unchanged')
  })

  it('forgets a tag whose element went away', () => {
    const view = createTagView()
    const element = fakeElement()
    view.set('core', element as unknown as HTMLElement)
    view.set('core', null)
    view.place('core', 10, 20)
    expect(element.dataset.visible).toBeUndefined()
  })
})
