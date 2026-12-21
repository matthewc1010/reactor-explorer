/** Smaller moves than this, in pixels, are not written to the page. */
const STILL_PX = 0.25

/**
 * The name tags that stay on the parts while labels are shown. The tag layer hands over one element
 * for each part, and the tracker inside the canvas moves them every frame, without drawing the page
 * again.
 */
export interface TagView {
  /** Gives the element of one part's tag, or null when it goes away. */
  set(id: string, element: HTMLElement | null): void
  /** Puts a tag's dot on a point of the stage, in pixels. Safe to call every frame. */
  place(id: string, x: number, y: number): void
  hide(id: string): void
}

interface Tag {
  readonly element: HTMLElement
  x: number
  y: number
  shown: boolean
}

export function createTagView(): TagView {
  const tags = new Map<string, Tag>()
  const show = (tag: Tag, shown: boolean) => {
    if (tag.shown === shown) return
    tag.shown = shown
    tag.element.dataset.visible = String(shown)
  }
  return {
    set(id, element) {
      if (element) tags.set(id, { element, x: NaN, y: NaN, shown: false })
      else tags.delete(id)
    },
    place(id, x, y) {
      const tag = tags.get(id)
      if (!tag) return
      show(tag, true)
      if (Math.abs(x - tag.x) < STILL_PX && Math.abs(y - tag.y) < STILL_PX) return
      tag.x = x
      tag.y = y
      tag.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    },
    hide(id) {
      const tag = tags.get(id)
      if (tag) show(tag, false)
    },
  }
}
