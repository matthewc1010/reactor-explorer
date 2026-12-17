import type { Subject } from '../shared'
import { extent, type KitExample } from './examples'

/** What the camera fits for one part of an example, or for all of it. */
export function partSubject(
  example: KitExample,
  part: 'all' | 'vessel' | 'fuel' | 'rods',
): Subject {
  const { low, high } = extent(example)
  const outer = (example.vessel.innerRadius + example.vessel.wall) * 2
  if (part === 'fuel') {
    const height = example.fuel.height + 1
    return {
      centre: [0, example.fuelY + example.fuel.height / 2, 0],
      width: example.coreRadius * 2,
      height,
    }
  }
  if (part === 'rods') {
    const height = example.rod.length + example.rod.shaft + example.fuel.height
    const up = example.rodsFrom === 'top' ? 1 : -1
    const start = example.rodsFrom === 'top' ? example.fuelY : example.fuelY + example.fuel.height
    return { centre: [0, start + (up * height) / 2, 0], width: example.coreRadius * 2, height }
  }
  if (part === 'vessel') {
    const top = example.vessel.height + (example.vessel.top?.shape === 'dome' ? 2.2 : 0.8)
    return { centre: [0, (low + top) / 2, 0], width: outer + 1, height: top - low }
  }
  return { centre: [0, (low + high) / 2, 0], width: outer + 1, height: high - low }
}
