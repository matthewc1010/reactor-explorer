import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three'

/** Small repeatable random numbers, so that the surfaces look the same on every visit. */
function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Smooth noise that repeats without a seam. Cell sizes must divide `size`. */
function addNoise(
  out: Float32Array,
  size: number,
  cellX: number,
  cellY: number,
  amount: number,
  random: () => number,
): void {
  const columns = size / cellX
  const rows = size / cellY
  const grid = Float32Array.from({ length: columns * rows }, () => random() - 0.5)
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++) {
    const gy = Math.floor(y / cellY)
    const ty = ease((y % cellY) / cellY)
    const low = gy * columns
    const high = ((gy + 1) % rows) * columns
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cellX)
      const tx = ease((x % cellX) / cellX)
      const right = (gx + 1) % columns
      const a = grid[low + gx]! * (1 - tx) + grid[low + right]! * tx
      const b = grid[high + gx]! * (1 - tx) + grid[high + right]! * tx
      out[y * size + x]! += (a * (1 - ty) + b * ty) * amount
    }
  }
}

function toTexture(values: Float32Array, size: number, metres: number, middle = 0.75): DataTexture {
  const data = new Uint8Array(size * size * 4)
  values.forEach((value, i) => {
    const byte = Math.round(Math.min(1, Math.max(0, middle + value)) * 255)
    data.fill(byte, i * 4, i * 4 + 3)
    data[i * 4 + 3] = 255
  })
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  // The shared geometry has UVs in metres.
  texture.repeat.setScalar(1 / metres)
  texture.needsUpdate = true
  return texture
}

/** Uneven roughness of forged steel: large soft patches with fine grain. */
export function createForgedTexture(size = 256): DataTexture {
  const random = createRandom(11)
  const values = new Float32Array(size * size)
  addNoise(values, size, 64, 64, 0.34, random)
  addNoise(values, size, 16, 16, 0.2, random)
  addNoise(values, size, 4, 4, 0.14, random)
  addNoise(values, size, 1, 1, 0.1, random)
  return toTexture(values, size, 1.6)
}

/** Fine lines from machining, running along u. */
export function createMachinedTexture(size = 256): DataTexture {
  const random = createRandom(23)
  const values = new Float32Array(size * size)
  addNoise(values, size, 128, 2, 0.22, random)
  addNoise(values, size, 64, 1, 0.2, random)
  addNoise(values, size, 64, 64, 0.2, random)
  return toTexture(values, size, 0.8)
}

/** Soft noise for moving coolant, stretched along v. It repeats after exactly 1 in both directions. */
export function createFlowTexture(size = 128): DataTexture {
  const random = createRandom(37)
  const values = new Float32Array(size * size)
  addNoise(values, size, 16, 64, 0.75, random)
  addNoise(values, size, 8, 32, 0.45, random)
  addNoise(values, size, 4, 16, 0.25, random)
  return toTexture(values, size, 1, 0.5)
}
