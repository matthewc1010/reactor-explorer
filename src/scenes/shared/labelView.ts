import { createCardPlace, placeCard, type Size } from './labels'

/**
 * The page elements of the label card. The label layer hands them over, and the tracker inside the
 * canvas moves them every frame, without drawing the page again.
 */
export interface LabelView {
  readonly setLayer: (element: HTMLDivElement | null) => void
  readonly setCard: (element: HTMLDivElement | null) => void
  readonly setLeader: (element: SVGLineElement | null) => void
  readonly setDot: (element: SVGCircleElement | null) => void
  /** Measures the card after it gets new words, and the space that the page keeps clear. */
  measure(frame: HTMLElement | null): void
  /** Puts the card next to a point on the stage, in pixels. Safe to call every frame. */
  place(anchorX: number, anchorY: number, stage: Size): void
  hide(): void
}

/** Smaller moves than this, in pixels, are not written to the page. */
const STILL_PX = 0.25

export function createLabelView(): LabelView {
  let layer: HTMLDivElement | null = null
  let card: HTMLDivElement | null = null
  let leader: SVGLineElement | null = null
  let dot: SVGCircleElement | null = null
  const cardSize = { width: 0, height: 0 }
  const insets = { top: 0, right: 0, bottom: 0, left: 0 }
  const place = createCardPlace()
  // What was last written, so that unchanged values are not written again.
  let shown = false
  let lastX = NaN
  let lastY = NaN
  let cardX = NaN
  let cardY = NaN

  const show = (next: boolean) => {
    if (shown === next || !layer) return
    shown = next
    layer.dataset.visible = String(next)
    // Place it again when it comes back, even if the part has not moved.
    lastX = NaN
  }
  const set = (element: Element, name: string, value: number) =>
    element.setAttribute(name, value.toFixed(1))

  return {
    setLayer(element) {
      layer = element
      shown = false
    },
    setCard(element) {
      card = element
    },
    setLeader(element) {
      leader = element
    },
    setDot(element) {
      dot = element
    },
    measure(frame) {
      if (card) {
        cardSize.width = card.offsetWidth
        cardSize.height = card.offsetHeight
      }
      const style = frame ? getComputedStyle(frame) : undefined
      const inset = (name: string) => parseFloat(style?.getPropertyValue(name) ?? '') || 0
      insets.right = inset('--stage-inset-right')
      insets.bottom = inset('--stage-inset-bottom')
      lastX = NaN
    },
    place(anchorX, anchorY, stage) {
      if (!card || !leader || !dot) return
      show(true)
      if (Math.abs(anchorX - lastX) < STILL_PX && Math.abs(anchorY - lastY) < STILL_PX) return
      lastX = anchorX
      lastY = anchorY
      placeCard(anchorX, anchorY, cardSize, stage, insets, place)
      // Written as "not still", so that the first place, compared with NaN, is always written.
      if (!(Math.abs(place.x - cardX) < STILL_PX && Math.abs(place.y - cardY) < STILL_PX)) {
        cardX = place.x
        cardY = place.y
        card.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px)`
      }
      set(leader, 'x1', anchorX)
      set(leader, 'y1', anchorY)
      set(leader, 'x2', place.endX)
      set(leader, 'y2', place.endY)
      set(dot, 'cx', anchorX)
      set(dot, 'cy', anchorY)
    },
    hide() {
      show(false)
    },
  }
}
