import type { ComponentInfo } from '../../data/types'
import type { Subject, View } from './framing'
import type { Point3 } from './pipePath'

/** The words for one part of a model. Reactor scenes take them from the reactor's content file. */
export interface PartLabel {
  /** Unique inside one stage. */
  readonly id: string
  readonly name: string
  /** One plain sentence that says what the part does. */
  readonly line: string
}

/**
 * The label words for each part, from a reactor's content file, by part id. A part that the content
 * does not name yet has no label, and is drawn without one.
 */
export function labelsFrom(components: readonly ComponentInfo[]): ReadonlyMap<string, PartLabel> {
  return new Map(
    components.map(({ id, label, description }) => [id, { id, name: label, line: description }]),
  )
}

/**
 * How a stage shows labels. `hover`: a card names the part under the pointer. `tags`: also a name tag
 * on every part. `none`: no tags, and no card from the pointer.
 */
export type LabelMode = 'hover' | 'tags' | 'none'

/** Only `tags` draws the name tags. In the other modes the tag layer is not on the page at all. */
export const showsTags = (mode: LabelMode) => mode === 'tags'

/** A focused part fills a little less than the screen, so that what it joins to can still be seen. */
export const FOCUS_ZOOM = 0.8

/** Elevation that a focused view keeps to, in radians, so that it never looks straight down. */
export const FOCUS_ELEVATION = { lowest: 0.06, highest: 0.75 } as const

/**
 * The view that fits a focused part. It keeps the direction that the camera looks from, so that moving
 * in feels like stepping closer and not like a jump to somewhere else.
 */
export function focusView(azimuth: number, elevation: number): View {
  return {
    azimuth,
    elevation: Math.min(FOCUS_ELEVATION.highest, Math.max(FOCUS_ELEVATION.lowest, elevation)),
    zoom: FOCUS_ZOOM,
  }
}

/** The subject that fits a box, given as its lowest and highest corners. Never smaller than `least`. */
export function boxSubject(low: Point3, high: Point3, least = 0.4): Subject {
  const across = Math.max(high[0] - low[0], high[2] - low[2])
  return {
    centre: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2],
    width: Math.max(least, across),
    height: Math.max(least, high[1] - low[1]),
  }
}

export interface Size {
  readonly width: number
  readonly height: number
}

/** Space at each side of the stage that the card must keep clear of, in pixels. */
export interface Insets {
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
}

/** Written by `placeCard`, so that it can run every frame without making objects. */
export interface CardPlace {
  /** Top left corner of the card. */
  x: number
  y: number
  /** Where the leader line meets the card. */
  endX: number
  endY: number
}

export const createCardPlace = (): CardPlace => ({ x: 0, y: 0, endX: 0, endY: 0 })

/** How far the card stands from the point it names, in pixels. */
export const CARD_GAP = 30
const EDGE = 12

/**
 * Places the card beside the point that it names: above and to the right if it fits, otherwise on the
 * other side. It always stays inside the stage.
 */
export function placeCard(
  anchorX: number,
  anchorY: number,
  card: Size,
  stage: Size,
  insets: Insets,
  out: CardPlace,
): CardPlace {
  const left = insets.left + EDGE
  const top = insets.top + EDGE
  const right = stage.width - insets.right - EDGE
  const bottom = stage.height - insets.bottom - EDGE

  const toRight = anchorX + CARD_GAP + card.width <= right || anchorX - CARD_GAP - card.width < left
  const above = anchorY - CARD_GAP - card.height >= top || anchorY + CARD_GAP + card.height > bottom
  const wantedX = toRight ? anchorX + CARD_GAP : anchorX - CARD_GAP - card.width
  const wantedY = above ? anchorY - CARD_GAP - card.height : anchorY + CARD_GAP
  const x = clamp(wantedX, left, Math.max(left, right - card.width))
  const y = clamp(wantedY, top, Math.max(top, bottom - card.height))
  out.x = x
  out.y = y
  out.endX = toRight ? x : x + card.width
  out.endY = above ? y + card.height : y
  return out
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

/** A pointer that moves further than this between press and release is turning the model. */
export const CLICK_SLOP_PX = 6

/** True when a press and release on a part should focus the camera on it. */
export const isClick = (movedPx: number) => movedPx <= CLICK_SLOP_PX
