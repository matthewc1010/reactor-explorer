import { sliceAt, type Cut } from './cut'
import { fuelCorners, type FuelSpec } from './fuelSpec'
import type { Site } from './types'

export interface FuelSlices {
  /** The cut goes through these, so every pin is drawn. */
  readonly sliced: readonly Site[]
  /** Seen from the side. */
  readonly exposed: readonly Site[]
  /** Surrounded by other assemblies, so only the two ends can be seen. */
  readonly buried: readonly Site[]
  /** Every assembly that the cut does not open: `exposed` and `buried` together, front first. */
  readonly whole: readonly Site[]
}

/** Sorts a core by how much of each assembly can be seen. Those nearest to the cut come first. */
export function sliceFuel(
  spec: FuelSpec,
  sites: readonly Site[],
  cut: Cut,
  openBehind = 0,
): FuelSlices {
  const corners = fuelCorners(spec)
  const towards: Site = [Math.sin(cut.centre), Math.cos(cut.centre)]
  // Drawing front to back lets the graphics card skip what is hidden.
  const ordered = [...sites].sort(
    (a, b) => b[0] * towards[0] + b[1] * towards[1] - (a[0] * towards[0] + a[1] * towards[1]),
  )
  const sliced: Site[] = []
  const whole: Site[] = []
  for (const site of ordered) {
    const slice = sliceAt(cut, site, corners, openBehind)
    if (slice === 'sliced') sliced.push(site)
    else if (slice === 'whole') whole.push(site)
  }
  // Round assemblies leave gaps that you can see through, so none of them are buried.
  const sides = spec.shape === 'square' ? 4 : spec.shape === 'hex' ? 6 : Infinity
  const isBuried = ([x, z]: Site) =>
    whole.filter(([ox, oz]) => {
      const gap = Math.hypot(ox - x, oz - z)
      return gap > 1e-4 && gap < spec.width * 1.1
    }).length >= sides
  return {
    sliced,
    exposed: whole.filter((site) => !isBuried(site)),
    buried: whole.filter(isBuried),
    whole,
  }
}
