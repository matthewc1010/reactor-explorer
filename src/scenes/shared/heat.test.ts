import { Color, SRGBColorSpace } from 'three'
import { describe, expect, it } from 'vitest'
import { heatColour } from '../../data/theme'
import { createHeatRamp, setHeatColour } from './heat'

describe('heat', () => {
  it('converts the theme colour from sRGB to linear', () => {
    const srgb: [number, number, number] = [0, 0, 0]
    heatColour(0.6, srgb)
    const colour = setHeatColour(new Color(), 0.6)
    expect(colour.r).toBeLessThan(srgb[0])
    const back = colour.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace)
    expect(back.r).toBeCloseTo(srgb[0], 4)
    expect(back.g).toBeCloseTo(srgb[1], 4)
    expect(back.b).toBeCloseTo(srgb[2], 4)
  })

  it('stores the same scale in the shader ramp', () => {
    const ramp = createHeatRamp(11)
    expect(ramp.colorSpace).toBe(SRGBColorSpace)
    const srgb: [number, number, number] = [0, 0, 0]
    heatColour(0.5, srgb)
    expect(ramp.image.data![5 * 4]).toBe(Math.round(srgb[0] * 255))
  })
})
