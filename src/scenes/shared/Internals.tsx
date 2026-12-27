import { useMemo } from 'react'
import { DoubleSide } from 'three'
import type { Cut } from './cut'
import { boreShader, holeShader, type Bore, type HolePattern, type PlateOpening } from './openings'
import { useStage } from './palette'
import { Profile } from './profile'
import { Shell } from './Shell'
import { createShellMetals } from './shellMetals'
import { SiteInstances } from './SiteInstances'
import { join, pin, sleeve } from './solids'
import type { Site } from './types'
import { useDispose } from './useDispose'

const NO_BORES: readonly Bore[] = []
const NO_OPENINGS: readonly PlateOpening[] = []

interface CoreBarrelProps {
  readonly innerRadius: number
  readonly wall: number
  readonly bottomY: number
  readonly topY: number
  /** Width of the ledge at the top that hangs on the vessel. */
  readonly ledge?: number
  readonly cut: Cut
  /** Openings that line up with the outlet nozzles. */
  readonly bores?: readonly Bore[]
}

/** The steel tube around the core. It sends coolant down the outside and up through the fuel. */
export function CoreBarrel({
  innerRadius,
  wall,
  bottomY,
  topY,
  ledge = 0,
  cut,
  bores = NO_BORES,
}: CoreBarrelProps) {
  const { palette } = useStage()
  const profile = useMemo(() => {
    const outer = innerRadius + wall
    if (ledge <= 0) {
      return Profile.ring([
        [outer, bottomY, 0.015],
        [outer, topY, 0.015],
        [innerRadius, topY, 0.015],
        [innerRadius, bottomY, 0.015],
      ])
    }
    return Profile.ring([
      [outer, bottomY, 0.015],
      [outer, topY - wall * 2.4, 0.03],
      [outer + ledge, topY - wall * 2.4, 0.015],
      [outer + ledge, topY, 0.015],
      [innerRadius, topY, 0.015],
      [innerRadius, bottomY, 0.015],
    ])
  }, [innerRadius, wall, bottomY, topY, ledge])
  const metal = useMemo(
    () => createShellMetals(palette, 'internal', { key: 'bores', ...boreShader(bores) }),
    [palette, bores],
  )
  useDispose(metal)
  return (
    <Shell
      profile={profile}
      cut={cut}
      surface={metal.surface}
      section={metal.section}
      bevel={0.006}
    />
  )
}

/** One plate of a `GridPlates` stack. */
export interface Plate {
  /** Bottom of the plate. */
  readonly y: number
  readonly thickness: number
}

interface GridPlatesProps {
  readonly radius: number
  /** Keep the array the same between renders. */
  readonly plates: readonly Plate[]
  readonly holes: HolePattern
  /** Larger holes for parts that pass through, such as control rods. Keep the array the same. */
  readonly openings?: readonly PlateOpening[]
  readonly cut: Cut
}

/**
 * Thick plates full of flow holes, above or below the core. The cut goes through the holes too.
 * Plates with the same holes are drawn together, in two draw calls.
 */
export function GridPlates({
  radius,
  plates,
  holes,
  openings = NO_OPENINGS,
  cut,
}: GridPlatesProps) {
  const { palette } = useStage()
  const profiles = useMemo(
    () =>
      plates.map(({ y, thickness }) =>
        new Profile(0, y)
          .line(radius, y, 0.02)
          .line(radius, y + thickness, 0.02)
          .line(0, y + thickness)
          .line(0, y),
      ),
    [radius, plates],
  )
  const metal = useMemo(() => {
    const patch = { key: 'holes', ...holeShader(holes, openings) }
    return createShellMetals(palette, 'internal', patch, { side: DoubleSide })
  }, [palette, holes, openings])
  useDispose(metal)
  return (
    <Shell
      profile={profiles}
      cut={cut}
      surface={metal.surface}
      section={metal.section}
      bevel={0.006}
      castShadow={false}
    />
  )
}

interface GridPlateProps extends Omit<GridPlatesProps, 'plates'>, Plate {}

/** One thick plate full of flow holes. */
export function GridPlate({ y, thickness, ...rest }: GridPlateProps) {
  const plates = useMemo(() => [{ y, thickness }], [y, thickness])
  return <GridPlates plates={plates} {...rest} />
}

interface ColumnsProps {
  readonly sites: readonly Site[]
  readonly from: number
  readonly to: number
  readonly radius: number
  /** Adds a collar at each end. */
  readonly collars?: boolean
}

/** Upright posts or guide tubes. */
export function Columns({ sites, from, to, radius, collars = true }: ColumnsProps) {
  const { palette } = useStage()
  const geometry = useMemo(() => {
    const pieces = [pin([0, 0], radius, from, to, 14)]
    if (collars) {
      const size = radius * 1.35
      pieces.push(
        sleeve(14, size, radius * 0.9, from, from + radius),
        sleeve(14, size, radius * 0.9, to - radius, to),
      )
    }
    return join(pieces)
  }, [from, to, radius, collars])
  // The shared metal has surface textures, which need UVs that these posts do not have.
  const material = useMemo(
    () => palette.create('internal', { roughnessMap: null, roughness: 0.42 }),
    [palette],
  )
  useDispose(geometry, material)
  return <SiteInstances geometry={geometry} material={material} sites={sites} />
}
