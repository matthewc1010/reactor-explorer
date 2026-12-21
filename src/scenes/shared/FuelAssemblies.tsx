import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { CoolantId } from '../../data/types'
import type { Cut } from './cut'
import { createFuelMaterials } from './fuelMaterial'
import { sliceFuel } from './fuelSlices'
import { fuelGeometry, type FuelSpec } from './fuelSpec'
import { createGlowColour } from './glowColour'
import { SiteInstances } from './SiteInstances'
import type { Getter, Site } from './types'
import { useDispose } from './useDispose'

interface FuelAssembliesProps {
  readonly spec: FuelSpec
  /** Keep the array the same between renders. */
  readonly sites: readonly Site[]
  readonly cut: Cut
  /** Height of the bottom of the fuel pins. */
  readonly y: number
  /**
   * Opens the fuel this far behind the cut, in metres. Use it when the cut runs between assemblies, so
   * that the boxes in front are open and the pins show.
   */
  readonly openBehind?: number
  /**
   * A baffle or wrapper hides the sides and bottom of the core. Assemblies that the cut does not open
   * then show only their top fittings, which saves most of the triangles of a large core.
   */
  readonly walled?: boolean
  readonly coolant: CoolantId
  /** Fission rate, where 1 is rated power. Drives the light between the pins. */
  readonly getPower: Getter
  /** Fuel temperature on the heat scale, 0 to 1. Drives the colour of the pins. */
  readonly getTemperature: Getter
}

/** A whole core of fuel in three draw calls. The cut goes straight through the assemblies in its way. */
export function FuelAssemblies({
  spec,
  sites,
  cut,
  y,
  openBehind = 0,
  walled = false,
  coolant,
  getPower,
  getTemperature,
}: FuelAssembliesProps) {
  const whole = useMemo(() => fuelGeometry(spec, 'whole'), [spec])
  const sliced = useMemo(() => fuelGeometry(spec, 'sliced', cut.centre), [spec, cut])
  const ends = useMemo(() => fuelGeometry(spec, walled ? 'tops' : 'ends'), [spec, walled])
  const slices = useMemo(
    () => sliceFuel(spec, sites, cut, openBehind),
    [spec, sites, cut, openBehind],
  )
  const coreRadius = useMemo(
    () => Math.max(...sites.map(([x, z]) => Math.hypot(x, z))) + spec.width / 2,
    [spec, sites],
  )
  const materials = useMemo(
    () =>
      createFuelMaterials({
        glow: createGlowColour(coolant),
        coreRadius,
        height: spec.height,
        cut,
        openBehind,
      }),
    [coolant, coreRadius, spec, cut, openBehind],
  )
  useDispose(whole, sliced, ends, materials)
  useFrame(() => materials.update(getPower(), getTemperature()))

  return (
    <group position-y={y}>
      <SiteInstances geometry={sliced} material={materials.sliced} sites={slices.sliced} />
      {walled ? (
        <SiteInstances geometry={ends} material={materials.whole} sites={slices.whole} />
      ) : (
        <>
          <SiteInstances geometry={whole} material={materials.whole} sites={slices.exposed} />
          <SiteInstances geometry={ends} material={materials.whole} sites={slices.buried} />
        </>
      )}
    </group>
  )
}
