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
  /**
   * Puts a tag's dot on a point of the stage, in pixels. The name goes to the right of the dot, or to
   * the left when it would run off a stage this wide. Safe to call every frame.
   */
  place(id: string, x: number, y: number, stageWidth: number): void
  hide(id: string): void
}

interface Tag {
  readonly element: HTMLElement
  x: number
  y: number
  shown: boolean
  left: boolean
  /** Measured once, the first time the tag is placed. Its words do not change. */
  width: number
}

/** Room kept between a name and the edge of the stage, in pixels. */
const EDGE_PX = 12

export function createTagView(): TagView {
  const tags = new Map<string, Tag>()
  const show = (tag: Tag, shown: boolean) => {
    if (tag.shown === shown) return
    tag.shown = shown
    tag.element.dataset.visible = String(shown)
  }
  return {
    set(id, element) {
      // React hands the same element over again when the layer draws again, so start from what the
      // element already shows.
      if (element) {
        tags.set(id, {
          element,
          x: NaN,
          y: NaN,
          shown: element.dataset.visible === 'true',
          left: element.dataset.side === 'left',
          width: 0,
        })
      } else tags.delete(id)
    },
    place(id, x, y, stageWidth) {
      const tag = tags.get(id)
      if (!tag) return
      show(tag, true)
      if (tag.width === 0) tag.width = tag.element.offsetWidth
      const left = x + tag.width + EDGE_PX > stageWidth
      if (left !== tag.left) {
        tag.left = left
        tag.element.dataset.side = left ? 'left' : 'right'
      }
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

/** A place on the stage in pixels, written by `trackTags` callers so that no object is made per frame. */
export interface StagePoint {
  x: number
  y: number
}

/** What `trackTags` needs to know about the labels on the stage. */
export interface TagLabels {
  getState(): {
    readonly parts: readonly { readonly id: string }[]
    readonly focused: string | null
  }
  shown(): string | null
}

/**
 * Shows, moves or hides every tag for one frame. A tag hides while any part is focused, while its own
 * card is open, and when `locate` says that its part is not on the stage. Safe to call every frame.
 */
export function trackTags(
  labels: TagLabels,
  view: TagView,
  locate: (id: string, out: StagePoint) => boolean,
  point: StagePoint,
  stageWidth: number,
): void {
  const { parts, focused } = labels.getState()
  const shown = labels.shown()
  for (let i = 0; i < parts.length; i++) {
    const { id } = parts[i]!
    if (focused === null && id !== shown && locate(id, point))
      view.place(id, point.x, point.y, stageWidth)
    else view.hide(id)
  }
}
