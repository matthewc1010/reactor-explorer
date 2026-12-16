import type { Locator, Page } from '@playwright/test'

/** A screenshot as numbers: red, green, blue for each pixel, from 0 to 255. */
export interface Pixels {
  width: number
  height: number
  rgb: number[]
}

/** Takes a screenshot of one element and reads its pixels. */
export async function pixelsOf(page: Page, target: Locator): Promise<Pixels> {
  const shot = (await target.screenshot()).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const copy = document.createElement('canvas')
    copy.width = image.width
    copy.height = image.height
    const context = copy.getContext('2d')!
    context.drawImage(image, 0, 0)
    const all = context.getImageData(0, 0, copy.width, copy.height).data
    const rgb: number[] = []
    for (let i = 0; i < all.length; i += 4) rgb.push(all[i]!, all[i + 1]!, all[i + 2]!)
    return { width: copy.width, height: copy.height, rgb }
  }, shot)
}

/** Share of pixels that clearly differ, from 0 to 1. */
export function changed(before: Pixels, after: Pixels): number {
  if (before.rgb.length !== after.rgb.length) return 1
  let count = 0
  for (let i = 0; i < before.rgb.length; i += 3) {
    const difference = Math.max(
      Math.abs(before.rgb[i]! - after.rgb[i]!),
      Math.abs(before.rgb[i + 1]! - after.rgb[i + 1]!),
      Math.abs(before.rgb[i + 2]! - after.rgb[i + 2]!),
    )
    if (difference > 16) count += 1
  }
  return count / (before.rgb.length / 3)
}

/** The columns of the picture that hold a strong colour, as shares of its width. */
export function colouredColumns(image: Pixels): { first: number; last: number } {
  let first = image.width
  let last = -1
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 3
      const channels = [image.rgb[i]!, image.rgb[i + 1]!, image.rgb[i + 2]!]
      if (Math.max(...channels) - Math.min(...channels) > 90) {
        first = Math.min(first, x)
        last = Math.max(last, x)
      }
    }
  }
  return { first: first / image.width, last: last / image.width }
}

export interface TextContrast {
  text: string
  ratio: number
  colour: string
  background: string
}

/**
 * Contrast of every piece of visible text against the colours stacked up behind it.
 * Text over an image or a gradient cannot be worked out this way, and is returned in `unknown`.
 * Disabled controls are left out, as in WCAG.
 */
export async function textContrast(
  page: Page,
): Promise<{ measured: TextContrast[]; unknown: string[] }> {
  return page.evaluate(() => {
    type Colour = [red: number, green: number, blue: number, alpha: number]
    const dot = document.createElement('canvas')
    dot.width = dot.height = 1
    const context = dot.getContext('2d', { willReadFrequently: true })!
    const known = new Map<string, Colour>()
    const read = (css: string): Colour => {
      const found = known.get(css)
      if (found) return found
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = css
      context.fillRect(0, 0, 1, 1)
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
      const colour: Colour = [red!, green!, blue!, alpha! / 255]
      known.set(css, colour)
      return colour
    }
    const over = (top: Colour, below: Colour): Colour => {
      const mix = (i: 0 | 1 | 2) => top[i] * top[3] + below[i] * (1 - top[3])
      return [mix(0), mix(1), mix(2), 1]
    }
    const light = (colour: Colour) => {
      const part = (value: number) =>
        value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
      return 0.2126 * part(colour[0]) + 0.7152 * part(colour[1]) + 0.0722 * part(colour[2])
    }
    const name = (colour: Colour) => colour.slice(0, 3).map(Math.round).join(' ')

    const measured: TextContrast[] = []
    const unknown: string[] = []
    for (const element of document.body.querySelectorAll('*')) {
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent!.trim())
        .join(' ')
        .trim()
      const box = element.getBoundingClientRect()
      if (!text || box.width <= 1 || box.height <= 1) continue
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      if (element.closest(':disabled, [aria-disabled="true"], label:has(:disabled)')) continue
      let opacity = 1
      const layers: Colour[] = []
      let picture = false
      for (let at: Element | null = element; at; at = at.parentElement) {
        const style = getComputedStyle(at)
        opacity *= Number(style.opacity)
        if (style.backgroundImage !== 'none') picture = true
        const layer = read(style.backgroundColor)
        if (layer[3] > 0) layers.push(layer)
        if (layer[3] === 1 || picture) break
      }
      if (picture) {
        unknown.push(text.slice(0, 50))
        continue
      }
      const background = layers.reduceRight<Colour>(
        (below, top) => over(top, below),
        [255, 255, 255, 1],
      )
      const ink = read(getComputedStyle(element).color)
      const colour = over([ink[0], ink[1], ink[2], ink[3] * opacity], background)
      const [bright, dark] = [light(colour), light(background)].sort((a, b) => b - a)
      measured.push({
        text: text.slice(0, 50),
        ratio: Number(((bright! + 0.05) / (dark! + 0.05)).toFixed(2)),
        colour: name(colour),
        background: name(background),
      })
    }
    return { measured, unknown }
  })
}
