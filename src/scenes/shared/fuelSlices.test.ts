import { describe, expect, it } from 'vitest'
import { NO_CUT, type Cut } from './cut'
import { sliceFuel } from './fuelSlices'
import type { FuelSpec } from './fuelSpec'
import { squareSites } from './layouts'

const spec: FuelSpec = {
  shape: 'square',
  width: 0.98,
  height: 3,
  pinsAcross: 9,
  pinRadius: 0.03,
  spacers: 4,
}
const quarter: Cut = { centre: Math.PI / 4, sweep: Math.PI / 2 }
const sites = squareSites(5, 1, 10)

describe('sliceFuel', () => {
  it('hides only the inside of an uncut core', () => {
    const { sliced, exposed, buried } = sliceFuel(spec, sites, NO_CUT)
    expect([sliced.length, exposed.length, buried.length]).toEqual([0, 16, 9])
  })

  it('drops the assemblies in the cut and slices those on its faces', () => {
    const { sliced, exposed, buried } = sliceFuel(spec, sites, quarter)
    expect(sliced).toHaveLength(5)
    expect(sliced.length + exposed.length + buried.length).toBe(25 - 4)
  })

  it('draws assemblies behind a sliced one in full, because you can see through it', () => {
    const { exposed } = sliceFuel(spec, sites, quarter)
    expect(exposed).toContainEqual([-1, 1])
  })

  it('never buries round assemblies', () => {
    expect(sliceFuel({ ...spec, shape: 'round' }, sites, NO_CUT).buried).toHaveLength(0)
  })
})
