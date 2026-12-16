import { describe, expect, test } from 'vitest'
import { physics as pwr } from '../data/reactors/pwr/physics'
import { netEfficiency } from './power'

const { power } = pwr

describe('net efficiency', () => {
  const temperatures = Array.from({ length: 100 }, (_, i) => 310 + i * 12)

  test('is about a third for the PWR', () => {
    expect(netEfficiency(power, 599.15)).toBeCloseTo(0.68 * (1 - 303.15 / 599.15), 12)
  })

  test('rises with outlet temperature up to its cap', () => {
    temperatures.slice(1).forEach((hotK, i) => {
      const before = netEfficiency(power, temperatures[i]!)
      const after = netEfficiency(power, hotK)
      if (after < power.maxEfficiency) expect(after).toBeGreaterThan(before)
      else expect(after).toBe(power.maxEfficiency)
    })
    expect(netEfficiency(power, 1300)).toBe(power.maxEfficiency)
  })

  test('stays below the Carnot limit', () => {
    for (const hotK of temperatures) {
      expect(netEfficiency(power, hotK)).toBeLessThan(1 - power.coldTemperatureK / hotK)
    }
  })

  test('is zero, not negative, when the outlet is colder than the cold end', () => {
    expect(netEfficiency(power, 290)).toBe(0)
  })
})
