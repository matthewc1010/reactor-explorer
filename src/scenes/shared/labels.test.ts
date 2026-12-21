import { describe, expect, it } from 'vitest'
import { cameraFor, fitDistance, type Subject } from './framing'
import {
  boxSubject,
  CARD_GAP,
  createCardPlace,
  FOCUS_ELEVATION,
  FOCUS_ZOOM,
  focusView,
  isClick,
  labelsFrom,
  placeCard,
} from './labels'

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }
const stage = { width: 1000, height: 600 }
const card = { width: 240, height: 70 }

describe('labelsFrom', () => {
  it('turns content components into part labels by id', () => {
    const labels = labelsFrom([{ id: 'core', label: 'Core', description: 'Fission makes heat.' }])
    expect(labels.get('core')).toEqual({ id: 'core', name: 'Core', line: 'Fission makes heat.' })
    expect(labels.get('vessel')).toBeUndefined()
  })
})

describe('focusView', () => {
  it('keeps the direction that the camera looks from', () => {
    expect(focusView(1.2, 0.3)).toEqual({ azimuth: 1.2, elevation: 0.3, zoom: FOCUS_ZOOM })
  })

  it('never looks straight down or from below the part', () => {
    expect(focusView(0, 1.4).elevation).toBe(FOCUS_ELEVATION.highest)
    expect(focusView(0, -0.3).elevation).toBe(FOCUS_ELEVATION.lowest)
  })

  it('moves the camera closer for a smaller part, looking at its middle', () => {
    const whole: Subject = { centre: [0, 5, 0], width: 6, height: 14 }
    const part: Subject = { centre: [3, 2, -1], width: 1.5, height: 2 }
    const view = focusView(0.4, 0.2)
    const [x, y, z, tx, ty, tz] = cameraFor(part, view, 28, 1.6)
    expect([tx, ty, tz]).toEqual([3, 2, -1])
    const distance = Math.hypot(x - tx, y - ty, z - tz)
    expect(distance).toBeCloseTo(fitDistance(part, 28, 1.6) / FOCUS_ZOOM)
    expect(distance).toBeLessThan(fitDistance(whole, 28, 1.6) / 3)
  })
})

describe('boxSubject', () => {
  it('fits the box from any side', () => {
    expect(boxSubject([-1, 0, -3], [1, 4, 1])).toEqual({ centre: [0, 2, -1], width: 4, height: 4 })
  })

  it('never makes a subject too small to frame', () => {
    const flat = boxSubject([0, 1, 0], [0.1, 1, 0.1], 0.4)
    expect(flat.width).toBe(0.4)
    expect(flat.height).toBe(0.4)
  })
})

describe('placeCard', () => {
  it('puts the card above and to the right when there is room', () => {
    const place = placeCard(300, 300, card, stage, NO_INSETS, createCardPlace())
    expect(place.x).toBe(300 + CARD_GAP)
    expect(place.y).toBe(300 - CARD_GAP - card.height)
    // The line meets the corner of the card nearest the point.
    expect([place.endX, place.endY]).toEqual([place.x, place.y + card.height])
  })

  it('flips to the left near the right edge, and below near the top', () => {
    const place = placeCard(900, 40, card, stage, NO_INSETS, createCardPlace())
    expect(place.x + card.width).toBe(900 - CARD_GAP)
    expect(place.y).toBe(40 + CARD_GAP)
    expect([place.endX, place.endY]).toEqual([place.x + card.width, place.y])
  })

  it('stays inside the stage and clear of the insets', () => {
    const insets = { top: 0, right: 300, bottom: 100, left: 0 }
    for (const [x, y] of [
      [0, 0],
      [1000, 600],
      [690, 480],
      [500, 300],
    ] as const) {
      const place = placeCard(x, y, card, stage, insets, createCardPlace())
      expect(place.x).toBeGreaterThanOrEqual(0)
      expect(place.y).toBeGreaterThanOrEqual(0)
      expect(place.x + card.width).toBeLessThanOrEqual(stage.width - insets.right)
      expect(place.y + card.height).toBeLessThanOrEqual(stage.height - insets.bottom)
    }
  })

  it('writes into the object it is given', () => {
    const out = createCardPlace()
    expect(placeCard(300, 300, card, stage, NO_INSETS, out)).toBe(out)
  })
})

describe('isClick', () => {
  it('tells a click from a drag that turns the model', () => {
    expect(isClick(0)).toBe(true)
    expect(isClick(4)).toBe(true)
    expect(isClick(20)).toBe(false)
  })
})
