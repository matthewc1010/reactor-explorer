/**
 * Small pictures of a canvas, and measures on them. Every measure leaves out masked pixels, where
 * something on the page is drawn over the canvas.
 */
import { decodePng, shrink } from './png'

/** A rectangle in page pixels. */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface Picture {
  readonly width: number
  readonly height: number
  /** Red, green, blue for each pixel, 0 to 255. */
  readonly rgb: Uint8Array
  /** True where something is drawn on top of the canvas. Those pixels are left out. */
  readonly masked: readonly boolean[]
  /** The canvas box on the page when the picture was taken. */
  readonly box: Rect
}

/** Share of the pixels that both pictures show where a colour moved by more than `threshold`. */
export function changed(before: Picture, after: Picture, threshold = 12): number {
  if (before.rgb.length !== after.rgb.length) return 1
  let count = 0
  let seen = 0
  for (let p = 0; p < before.masked.length; p++) {
    if (before.masked[p] || after.masked[p]) continue
    seen += 1
    const i = p * 3
    const difference = Math.max(
      Math.abs(before.rgb[i]! - after.rgb[i]!),
      Math.abs(before.rgb[i + 1]! - after.rgb[i + 1]!),
      Math.abs(before.rgb[i + 2]! - after.rgb[i + 2]!),
    )
    if (difference > threshold) count += 1
  }
  return seen === 0 ? 0 : count / seen
}

/** Sum over the shown pixels, divided by their number. */
export function average(
  image: Picture,
  value: (red: number, green: number, blue: number) => number,
) {
  let sum = 0
  let seen = 0
  for (let p = 0; p < image.masked.length; p++) {
    if (image.masked[p]) continue
    seen += 1
    sum += value(image.rgb[p * 3]!, image.rgb[p * 3 + 1]!, image.rgb[p * 3 + 2]!)
  }
  return seen === 0 ? 0 : sum / seen
}

/**
 * Light water Cherenkov blue: bright, with blue well above red, and green well below blue (the theme
 * colour is #38b6ff). Brightness keeps out the darker cool end of the heat scale, and the green
 * limit keeps out its teal stop. To be tuned on the first real pictures.
 */
export function isGlowBlue(red: number, green: number, blue: number): boolean {
  return blue >= 150 && blue - red >= 70 && green <= blue * 0.8
}

/**
 * How much blue glow the picture shows: the brightness of every pixel where blue leads, summed and
 * divided by the shown pixels. Changed in the 2.2 check: the first measure (blue minus red on the
 * deepest blue pixels) went up when the power went down, because the brightest glow turns whiter.
 * On the real scene this one falls by about a quarter when power falls by a third.
 */
export function glow(image: Picture): number {
  return average(image, (r, g, b) =>
    b >= 120 && b >= r + 40 && b >= g ? 0.2126 * r + 0.7152 * g + 0.0722 * b : 0,
  )
}

/**
 * Share of pixels where red clearly leads blue: the warm half of the heat scale. Changed in the 2.2
 * check: the first measure (red at least 150 and 60 above blue) only caught the yellow stop, but the
 * hot end of the scale is a pale peach, and the scene mixes it with grey steel.
 */
export function warmShare(image: Picture): number {
  return average(image, (r, _g, b) => (r >= 100 && r - b >= 25 ? 1 : 0))
}

/** Pixels on an edge: a clear step to the right or below. */
export function edgeMap(image: Picture): boolean[] {
  const { width, height, rgb, masked } = image
  const edges: boolean[] = new Array<boolean>(width * height).fill(false)
  const step = (a: number, b: number) =>
    Math.max(
      Math.abs(rgb[a * 3]! - rgb[b * 3]!),
      Math.abs(rgb[a * 3 + 1]! - rgb[b * 3 + 1]!),
      Math.abs(rgb[a * 3 + 2]! - rgb[b * 3 + 2]!),
    )
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const p = y * width + x
      if (masked[p] || masked[p + 1] || masked[p + width]) continue
      edges[p] = step(p, p + 1) > 14 || step(p, p + width) > 14
    }
  }
  return edges
}

export function edgeShare(image: Picture): number {
  const edges = edgeMap(image)
  return edges.filter(Boolean).length / edges.length
}

export interface Extent {
  /** Shares of the canvas box, from 0 at the top or left to 1 at the bottom or right. */
  readonly top: number
  readonly bottom: number
  readonly left: number
  readonly right: number
}

/**
 * Where the model is. Pixels that differ clearly from the background of their row are foreground. The
 * background of a row is the average of its outer columns. Small cells that are mostly foreground
 * are joined up, and every group of at least `minCells` cells is part of the model. Thin floor lines
 * and masked labels drop out. Use a picture about 480 pixels wide, so that thin parts fill cells.
 */
export function modelExtent(image: Picture, minCells = 6): Extent | null {
  const { width, height, rgb, masked } = image
  const side = Math.max(2, Math.round(width * 0.03))
  const foreground: boolean[] = new Array<boolean>(width * height).fill(false)
  for (let y = 0; y < height; y++) {
    const background = [0, 0, 0]
    let count = 0
    for (let x = 0; x < width; x++) {
      if (x >= side && x < width - side) continue
      const p = y * width + x
      if (masked[p]) continue
      for (let c = 0; c < 3; c++) background[c]! += rgb[p * 3 + c]!
      count += 1
    }
    if (count === 0) continue
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      if (masked[p]) continue
      const difference = Math.max(
        ...[0, 1, 2].map((c) => Math.abs(rgb[p * 3 + c]! - background[c]! / count)),
      )
      foreground[p] = difference > 30
    }
  }
  const cell = 3
  const columns = Math.floor(width / cell)
  const rows = Math.floor(height / cell)
  const full: boolean[] = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let count = 0
      for (let dy = 0; dy < cell; dy++) {
        for (let dx = 0; dx < cell; dx++) {
          if (foreground[(row * cell + dy) * width + column * cell + dx]) count += 1
        }
      }
      full.push(count >= 4)
    }
  }
  // Every joined group that is not tiny counts, so that thin parts such as rod drives above a dark
  // band still belong to the model. Floor lines are too thin to fill a cell, so they never count.
  const group = new Array<boolean>(full.length).fill(false)
  const extent = { size: 0, top: rows, bottom: 0, left: columns, right: 0 }
  for (let start = 0; start < full.length; start++) {
    if (!full[start] || group[start]) continue
    const found = { size: 0, top: rows, bottom: 0, left: columns, right: 0 }
    const queue = [start]
    group[start] = true
    while (queue.length > 0) {
      const at = queue.pop()!
      const row = Math.floor(at / columns)
      const column = at % columns
      found.size += 1
      found.top = Math.min(found.top, row)
      found.bottom = Math.max(found.bottom, row + 1)
      found.left = Math.min(found.left, column)
      found.right = Math.max(found.right, column + 1)
      const next = [
        row > 0 ? at - columns : -1,
        row < rows - 1 ? at + columns : -1,
        column > 0 ? at - 1 : -1,
        column < columns - 1 ? at + 1 : -1,
      ]
      for (const n of next) {
        if (n < 0 || !full[n] || group[n]) continue
        group[n] = true
        queue.push(n)
      }
    }
    if (found.size < minCells) continue
    extent.size += found.size
    extent.top = Math.min(extent.top, found.top)
    extent.bottom = Math.max(extent.bottom, found.bottom)
    extent.left = Math.min(extent.left, found.left)
    extent.right = Math.max(extent.right, found.right)
  }
  if (extent.size === 0) return null
  return {
    top: extent.top / rows,
    bottom: extent.bottom / rows,
    left: extent.left / columns,
    right: extent.right / columns,
  }
}

export function changedBand(
  before: Picture,
  after: Picture,
): { top: number; bottom: number } | null {
  const rows: number[] = []
  for (let y = 0; y < before.height; y++) {
    let count = 0
    for (let x = 0; x < before.width; x++) {
      const p = y * before.width + x
      if (before.masked[p] || after.masked[p]) continue
      const i = p * 3
      const difference = Math.max(
        Math.abs(before.rgb[i]! - after.rgb[i]!),
        Math.abs(before.rgb[i + 1]! - after.rgb[i + 1]!),
        Math.abs(before.rgb[i + 2]! - after.rgb[i + 2]!),
      )
      if (difference > 12) count += 1
    }
    if (count / before.width > 0.02) rows.push(y)
  }
  if (rows.length === 0) return null
  return { top: rows[0]! / before.height, bottom: (rows.at(-1)! + 1) / before.height }
}

export const share = (value: number) => `${(value * 100).toFixed(2)}%`
export const extentText = (e: Extent | null) =>
  e
    ? `top ${share(e.top)}, bottom ${share(e.bottom)}, left ${share(e.left)}, right ${share(e.right)}`
    : 'none'

/**
 * Makes a picture from a screenshot of `box`, `width` pixels wide. Pixels under any of `covers` are
 * masked. Boxes are in page pixels.
 */
export function pictureFrom(
  file: Buffer,
  box: Rect,
  covers: readonly Rect[],
  width: number,
): Picture {
  const small = shrink(decodePng(file), width)
  const masked: boolean[] = []
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const pageX = box.x + ((x + 0.5) / small.width) * box.width
      const pageY = box.y + ((y + 0.5) / small.height) * box.height
      masked.push(
        covers.some(
          (rect) =>
            pageX >= rect.x &&
            pageX <= rect.x + rect.width &&
            pageY >= rect.y &&
            pageY <= rect.y + rect.height,
        ),
      )
    }
  }
  return { width: small.width, height: small.height, rgb: small.rgb, masked, box }
}
