/**
 * The shape of a generic large four-loop PWR, in metres. Sizes are close to a real plant of about
 * 3400 MWt, but rounded, and not copied from any one design. y = 0 is the bottom of the straight wall
 * of the vessel.
 */
import {
  guideSites,
  rodOpening,
  rodReach,
  rowSites,
  vesselBottom,
  vesselTop,
  type Cut,
  type FuelSpec,
  type HolePattern,
  type NozzleSpec,
  type PlateOpening,
  type Point3,
  type RodSpec,
  type Site,
  type Subject,
  type VesselSpec,
} from '../shared'
import { cutDepth, cutFaces } from '../shared/cut'

const deg = Math.PI / 180

/** The quarter that is cut away, facing the visitor. */
export const CUT: Cut = { centre: 45 * deg, sweep: 90 * deg }

/** Distance between fuel assemblies. A 17 x 17 assembly is about 0.214 m across. */
export const PITCH = 0.215

/**
 * One fuel assembly. Real ones have 17 x 17 pins of about 9.5 mm. These have 7 x 7 thicker pins, so
 * that each pin, and each control rod finger, can be seen.
 */
export const FUEL: FuelSpec = {
  shape: 'square',
  width: 0.21,
  height: 3.66,
  pinsAcross: 7,
  pinRadius: 0.0095,
  spacers: 6,
  fitting: 0.2,
  pinSegments: 8,
}

/** Rows of the usual 193 assembly core: 15 across, with the corners left out. */
const CORE_ROWS = [7, 11, 13, 13, 15, 15, 15, 15, 15, 15, 15, 13, 13, 11, 7] as const

export const FUEL_SITES: readonly Site[] = rowSites(CORE_ROWS, PITCH)

/** Grid place of a site, counted in assemblies from the middle. */
const gridOf = ([x, z]: Site): [number, number] => [Math.round(x / PITCH), Math.round(z / PITCH)]
const isEven = (n: number) => n % 2 === 0

/**
 * 53 rod cluster places, a usual number for this size of core: every second assembly in both
 * directions, and four more pairs on the diagonals.
 */
export const ROD_SITES: readonly Site[] = FUEL_SITES.filter((site) => {
  const [i, j] = gridOf(site)
  const diagonal = Math.abs(i) === Math.abs(j) && (Math.abs(i) === 3 || Math.abs(i) === 5)
  return (isEven(i) && isEven(j)) || diagonal
})

/**
 * The shutdown bank stays out in normal running and only a SCRAM drops it. The control bank follows
 * the rod slider. The two banks are mixed across the core, as in a real plant.
 */
const isShutdown = (site: Site) => {
  const [i, j] = gridOf(site)
  return isEven(i) && isEven(j) && isEven((i + j) / 2)
}
export const CONTROL_SITES = ROD_SITES.filter((site) => !isShutdown(site))
export const SHUTDOWN_SITES = ROD_SITES.filter(isShutdown)

const faces = cutFaces(CUT)

/**
 * Only rods that stand on a cut face can ever be seen. The rest are always inside fuel or a guide
 * tube, so they are not drawn at all.
 */
export const onCutFace = ([x, z]: Site) => {
  const depth = cutDepth(faces, x, z)
  return depth < 1e-4 && depth > -PITCH / 2
}
export const SEEN_CONTROL_SITES = CONTROL_SITES.filter(onCutFace)
export const SEEN_SHUTDOWN_SITES = SHUTDOWN_SITES.filter(onCutFace)

/** A cluster of thin absorber fingers on one spider, as in a real rod cluster control assembly. */
export const ROD: RodSpec = {
  kind: 'cluster',
  length: FUEL.height,
  shaft: 5.2,
  ringStep: 0.44,
  radius: 0.012,
  fingers: guideSites(FUEL),
}

/** Space left all round a rod in the holes and tubes it passes through. */
const ROD_CLEARANCE = 0.012

/** Each hot and cold nozzle pair belongs to one loop. The quarter in front is left clear. */
const LOOP_ANGLES = [80, -80, 145, -145].map((angle) => CUT.centre + angle * deg)
/** Half the angle between the hot and cold nozzle of one loop. */
const NOZZLE_SPREAD = 18 * deg
export const NOZZLE_Y = 7

export type NozzleRole = 'outlet' | 'inlet'

/** One nozzle with its role. Outlets go to the steam generators, inlets come back from the pumps. */
export interface PwrNozzle {
  readonly role: NozzleRole
  readonly angle: number
  readonly radius: number
}

export const NOZZLES: readonly PwrNozzle[] = LOOP_ANGLES.flatMap((loop) => {
  // Hot outlets sit on the side of the loop nearer the cut, so each pair is the same way round.
  const side = Math.sign(Math.sin(loop - CUT.centre))
  return [
    { role: 'outlet' as const, angle: loop - side * NOZZLE_SPREAD, radius: 0.37 },
    { role: 'inlet' as const, angle: loop + side * NOZZLE_SPREAD, radius: 0.35 },
  ]
})

const NOZZLE_LENGTH = 0.8

/** The vessel, with nozzles whose lining follows the water inside them. */
export function vesselSpec(getOutlet: () => number, getInlet: () => number): VesselSpec {
  return {
    innerRadius: 2.2,
    wall: 0.22,
    liner: 0.03,
    height: 9,
    bottom: { shape: 'dome', depth: 1.9 },
    top: { shape: 'dome', depth: 1.75 },
    flange: { width: 0.36, height: 0.4, bolts: 54 },
    welds: [0.02, 3.1, 6.1],
    nozzles: NOZZLES.map(({ role, angle, radius }): NozzleSpec => ({
      angle,
      y: NOZZLE_Y,
      radius,
      length: NOZZLE_LENGTH,
      getTemperature: role === 'outlet' ? getOutlet : getInlet,
    })),
  }
}

/** The vessel sizes without live values, for layout and tests. */
export const VESSEL = vesselSpec(
  () => 0,
  () => 0,
)

export const BARREL = { innerRadius: 1.88, wall: 0.055, bottomY: -0.05, topY: 8.95 } as const

/** Plates in the order the water meets them, from the bottom. y is the bottom of each plate. */
export const LOWER_SUPPORT = { y: -0.05, thickness: 0.34 } as const
export const LOWER_CORE_PLATE = { y: 0.85, thickness: 0.18 } as const
/** Bottom of the fuel pins. The bottom fittings stand on the lower core plate. */
export const FUEL_Y =
  LOWER_CORE_PLATE.y + LOWER_CORE_PLATE.thickness + (FUEL.fitting ?? 0.22) + 0.02
export const FUEL_TOP = FUEL_Y + FUEL.height
export const UPPER_CORE_PLATE = {
  y: FUEL_TOP + (FUEL.fitting ?? 0.22) + 0.05,
  thickness: 0.1,
} as const
export const UPPER_SUPPORT = { y: 8.45, thickness: 0.38 } as const

/** Flow holes in the core plates, two to each assembly. */
export const PLATE_HOLES: HolePattern = {
  grid: 'square',
  pitch: PITCH / 2,
  radius: 0.034,
  within: 1.75,
}
/** The thick plates below the core have fewer, larger holes. */
export const SUPPORT_HOLES: HolePattern = {
  grid: 'square',
  pitch: PITCH,
  radius: 0.045,
  within: 1.7,
}

/** Holes for the rods that are drawn. Hidden rods do not need them. */
export const ROD_OPENINGS: readonly PlateOpening[] = [
  ...SEEN_CONTROL_SITES,
  ...SEEN_SHUTDOWN_SITES,
].map((site) => rodOpening(ROD, site, ROD_CLEARANCE))

/** Guide tubes above the core are wide enough for the whole rod cluster to rise into them. */
export const GUIDE_RADIUS = rodReach(ROD) + ROD_CLEARANCE + 0.01

/** True when nothing of a post of this radius at `site` reaches into the cut. */
const clearOfCut = ([x, z]: Site, radius: number) => cutDepth(faces, x, z) < -radius

/**
 * Guide tubes stand above every rod, except rods on a cut face, so that those can be seen. Tubes that
 * would reach into the cut are left out too.
 */
export const GUIDE_SITES: readonly Site[] = ROD_SITES.filter(
  (site) => !onCutFace(site) && clearOfCut(site, GUIDE_RADIUS),
)

/** Posts that hold the upper core plate down, between the guide tubes. */
export const SUPPORT_COLUMN_RADIUS = 0.055
export const SUPPORT_COLUMN_SITES: readonly Site[] = FUEL_SITES.filter((site) => {
  const [i, j] = gridOf(site)
  const odd = !isEven(i) && !isEven(j)
  return (
    odd &&
    !ROD_SITES.includes(site) &&
    Math.hypot(...site) < 1.45 &&
    clearOfCut(site, SUPPORT_COLUMN_RADIUS)
  )
})

/** Short posts between the two plates below the core. */
export const LOWER_COLUMN_RADIUS = 0.07
export const LOWER_COLUMN_SITES: readonly Site[] = FUEL_SITES.filter((site) => {
  const [i, j] = gridOf(site)
  return (
    Math.abs(i) % 4 === 2 &&
    Math.abs(j) % 4 === 2 &&
    Math.hypot(...site) < 1.6 &&
    clearOfCut(site, LOWER_COLUMN_RADIUS)
  )
})

/** The rod drives on the head. Each is taller than the rod travel, so the shaft stays inside it. */
export const DRIVES = {
  y: vesselTop(VESSEL) + 0.05,
  height: 2.6,
  radius: 0.12,
  stem: 2,
} as const

/** Radius of the core, out to the corners of the outer assemblies. */
export const CORE_RADIUS = Math.max(
  ...FUEL_SITES.map(([x, z]) =>
    Math.hypot(Math.abs(x) + FUEL.width / 2, Math.abs(z) + FUEL.width / 2),
  ),
)

const OUTER_RADIUS = VESSEL.innerRadius + VESSEL.wall
const LOWEST = vesselBottom(VESSEL)
const HIGHEST = DRIVES.y + DRIVES.height

/** The whole model, for the camera. */
export const WHOLE: Subject = {
  centre: [0, (LOWEST + HIGHEST) / 2, 0],
  width: (OUTER_RADIUS + NOZZLE_LENGTH) * 2,
  height: HIGHEST - LOWEST,
}

/** Height of the floor under the model. */
export const FLOOR_Y = LOWEST - 0.25

const around = (angle: number, radius: number, y: number): Point3 => [
  Math.sin(angle) * radius,
  y,
  Math.cos(angle) * radius,
]

/** What the camera fits when it focuses on each labelled part, and where its label points. */
export const PARTS = {
  vessel: {
    focus: {
      centre: [0, (LOWEST + vesselTop(VESSEL)) / 2, 0],
      width: WHOLE.width,
      height: vesselTop(VESSEL) - LOWEST,
    },
    // On the outside wall, just to the side of the cut.
    anchor: around(CUT.centre + CUT.sweep / 2 + 0.3, OUTER_RADIUS, VESSEL.height * 0.42),
  },
  core: {
    focus: {
      centre: [0, FUEL_Y + FUEL.height / 2, 0],
      width: CORE_RADIUS * 2,
      height: FUEL.height + 1,
    },
    // Where the two cut faces of the core meet.
    anchor: [0, FUEL_Y + FUEL.height * 0.42, 0],
  },
  'control-rods': {
    focus: {
      centre: [0, (FUEL_Y + UPPER_SUPPORT.y + UPPER_SUPPORT.thickness) / 2, 0],
      width: CORE_RADIUS * 2,
      height: UPPER_SUPPORT.y + UPPER_SUPPORT.thickness - FUEL_Y + 0.6,
    },
    anchor: [0, FUEL_TOP + 1.2, 0],
  },
} as const satisfies Record<string, { focus: Subject; anchor: Point3 }>

export type PwrPartId = keyof typeof PARTS
