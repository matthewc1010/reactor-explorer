import { inflateSync } from 'node:zlib'

/** A decoded picture: red, green, blue for each pixel, 0 to 255, row by row. */
export interface RgbImage {
  readonly width: number
  readonly height: number
  readonly rgb: Uint8Array
}

/**
 * Reads the PNG files that Chromium writes for screenshots: 8 bits a channel, RGB or RGBA, not
 * interlaced. Done here in Node, so that the busy page does not have to decode its own pictures.
 */
export function decodePng(file: Buffer): RgbImage {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (!signature.every((byte, i) => file[i] === byte)) throw new Error('Not a PNG file')
  let width = 0
  let height = 0
  let channels = 0
  const parts: Buffer[] = []
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at)
    const type = file.toString('latin1', at + 4, at + 8)
    const data = file.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      const [depth, colour, , , interlace] = [data[8], data[9], data[10], data[11], data[12]]
      if (depth !== 8 || interlace !== 0 || (colour !== 2 && colour !== 6)) {
        throw new Error(`PNG kind not handled: depth ${depth}, colour ${colour}`)
      }
      channels = colour === 6 ? 4 : 3
    } else if (type === 'IDAT') parts.push(data)
    else if (type === 'IEND') break
    at += 12 + length
  }
  const raw = inflateSync(Buffer.concat(parts))
  const stride = width * channels
  const pixels = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    const row = y * (stride + 1) + 1
    for (let x = 0; x < stride; x++) {
      const value = raw[row + x]!
      const left = x >= channels ? pixels[y * stride + x - channels]! : 0
      const up = y > 0 ? pixels[(y - 1) * stride + x]! : 0
      const upLeft = y > 0 && x >= channels ? pixels[(y - 1) * stride + x - channels]! : 0
      let guess = 0
      if (filter === 1) guess = left
      else if (filter === 2) guess = up
      else if (filter === 3) guess = (left + up) >> 1
      else if (filter === 4) {
        const p = left + up - upLeft
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)]
        guess = a <= b && a <= c ? left : b <= c ? up : upLeft
      }
      pixels[y * stride + x] = (value + guess) & 255
    }
  }
  const rgb = new Uint8Array(width * height * 3)
  for (let p = 0; p < width * height; p++) {
    rgb[p * 3] = pixels[p * channels]!
    rgb[p * 3 + 1] = pixels[p * channels + 1]!
    rgb[p * 3 + 2] = pixels[p * channels + 2]!
  }
  return { width, height, rgb }
}

/** A smaller copy, `width` pixels wide. Each new pixel is the average of the pixels it covers. */
export function shrink(image: RgbImage, width: number): RgbImage {
  const height = Math.max(1, Math.round((width * image.height) / image.width))
  const rgb = new Uint8Array(width * height * 3)
  for (let y = 0; y < height; y++) {
    const fromY = Math.floor((y * image.height) / height)
    const toY = Math.max(fromY + 1, Math.floor(((y + 1) * image.height) / height))
    for (let x = 0; x < width; x++) {
      const fromX = Math.floor((x * image.width) / width)
      const toX = Math.max(fromX + 1, Math.floor(((x + 1) * image.width) / width))
      let red = 0
      let green = 0
      let blue = 0
      for (let sy = fromY; sy < toY; sy++) {
        for (let sx = fromX; sx < toX; sx++) {
          const i = (sy * image.width + sx) * 3
          red += image.rgb[i]!
          green += image.rgb[i + 1]!
          blue += image.rgb[i + 2]!
        }
      }
      const count = (toY - fromY) * (toX - fromX)
      const o = (y * width + x) * 3
      rgb[o] = Math.round(red / count)
      rgb[o + 1] = Math.round(green / count)
      rgb[o + 2] = Math.round(blue / count)
    }
  }
  return { width, height, rgb }
}
