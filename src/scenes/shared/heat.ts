import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three'
import { heatColour } from '../../data/theme'

const scratch: [number, number, number] = [0, 0, 0]

/** Heat colour from 0 (cool) to 1 (hot), converted to the linear colours that three.js lights with. */
export function setHeatColour(target: Color, position: number): Color {
  heatColour(position, scratch)
  return target.setRGB(scratch[0], scratch[1], scratch[2], SRGBColorSpace)
}

/** The heat scale for shaders. It is marked as sRGB, so a texture read gives linear colour. */
export function createHeatRamp(width = 256): DataTexture {
  const data = new Uint8Array(width * 4)
  for (let i = 0; i < width; i++) {
    heatColour(i / (width - 1), scratch)
    data[i * 4] = Math.round(scratch[0] * 255)
    data[i * 4 + 1] = Math.round(scratch[1] * 255)
    data[i * 4 + 2] = Math.round(scratch[2] * 255)
    data[i * 4 + 3] = 255
  }
  const texture = new DataTexture(data, width, 1, RGBAFormat, UnsignedByteType)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}
