import type { CoolantId } from '../../data/types'
import {
  everyNth,
  guideSites,
  hexSites,
  squareSites,
  vesselBottom,
  vesselTop,
  type Cut,
  type FuelSpec,
  type HolePattern,
  type RodSpec,
  type Site,
  rodReach,
  type VesselSpec,
  withoutSites,
} from '../shared'

/** Four very different reactors, to prove that the parts are not tied to one design. */
export interface KitExample {
  readonly name: string
  readonly coolant: CoolantId
  readonly glow: number
  readonly cut: Cut
  readonly vessel: VesselSpec
  readonly fuel: FuelSpec
  readonly fuelSites: readonly Site[]
  readonly fuelY: number
  readonly openBehind?: number
  readonly coreRadius: number
  readonly rod: RodSpec
  readonly rodSites: readonly Site[]
  readonly rodsFrom: 'top' | 'bottom'
  /** Each rod has an empty duct of its own in place of a fuel assembly. */
  readonly rodChannels?: boolean
  readonly drives?: {
    readonly y: number
    readonly height: number
    readonly radius: number
    readonly stem: number
  }
  readonly barrel: { readonly innerRadius: number; readonly wall: number; readonly topY: number }
  readonly plateHoles: HolePattern
}

const quarter: Cut = { centre: Math.PI / 4, sweep: Math.PI / 2 }
const deg = Math.PI / 180

const pwrFuel: FuelSpec = {
  shape: 'square',
  width: 0.335,
  height: 3,
  pinsAcross: 9,
  pinRadius: 0.0105,
  spacers: 6,
}
const pwrSites = squareSites(11, 0.345, 1.86)

const bwrFuel: FuelSpec = {
  shape: 'square',
  width: 0.36,
  height: 3,
  pinsAcross: 7,
  pinRadius: 0.018,
  spacers: 6,
  wrapper: true,
}
const bwrPitch = 0.43
// Blades stand in the gaps between boxes, so the fuel is half a place away from the middle.
const bwrSites = squareSites(10, bwrPitch, 2.15)

const fastFuel: FuelSpec = {
  shape: 'hex',
  width: 0.3,
  height: 1.7,
  pinsAcross: 9,
  pinRadius: 0.0135,
  spacers: 1,
  wrapper: true,
  fitting: 0.5,
}
const fastPitch = 0.312
// Rods take the places of some assemblies, three rings apart, each in an empty duct of its own.
const fastRodSites = hexSites(1, fastPitch * 3)
const fastSites = withoutSites(hexSites(6, fastPitch, 1.75), fastRodSites)

const gasFuel: FuelSpec = {
  shape: 'round',
  width: 0.42,
  height: 3.2,
  pinsAcross: 7,
  pinRadius: 0.024,
  spacers: 4,
  fitting: 0.16,
}
// Rods stand between the assemblies, so the fuel is half a place away from the middle.
const gasSites = squareSites(8, 0.56, 2.35)

export const EXAMPLES = {
  pressurised: {
    name: 'Tall pressure vessel, square fuel',
    coolant: 'light-water',
    glow: 1,
    cut: quarter,
    vessel: {
      innerRadius: 2.28,
      wall: 0.25,
      liner: 0.035,
      height: 6.1,
      bottom: { shape: 'dome', depth: 1.7 },
      top: { shape: 'dome', depth: 1.45 },
      flange: { width: 0.34, height: 0.34, bolts: 44 },
      welds: [0.02, 2.4, 4.1],
      nozzles: [
        { angle: 0, y: 4.75, radius: 0.36, length: 0.75 },
        { angle: 90 * deg, y: 4.75, radius: 0.36, length: 0.75 },
        { angle: 150 * deg, y: 4.75, radius: 0.36, length: 0.75 },
        { angle: 210 * deg, y: 4.75, radius: 0.36, length: 0.75 },
        { angle: 300 * deg, y: 4.75, radius: 0.36, length: 0.75 },
      ],
    },
    fuel: pwrFuel,
    fuelSites: pwrSites,
    fuelY: 0.55,
    coreRadius: 1.95,
    rod: {
      kind: 'cluster',
      length: 3.02,
      shaft: 3.8,
      radius: 0.019,
      fingers: guideSites(pwrFuel),
    },
    rodSites: everyNth(pwrSites, 0.345, 2).filter(([x, z]) => Math.hypot(x, z) < 1.6),
    rodsFrom: 'top',
    drives: { y: 8.75, height: 2.7, radius: 0.17, stem: 1.5 },
    barrel: { innerRadius: 1.98, wall: 0.065, topY: 6.05 },
    plateHoles: { grid: 'square', pitch: 0.1725, radius: 0.05, within: 1.85 },
  },
  boiling: {
    name: 'Blades from below, fuel in boxes',
    coolant: 'light-water',
    glow: 1.1,
    cut: quarter,
    vessel: {
      innerRadius: 2.75,
      wall: 0.18,
      liner: 0.03,
      // Tall, because the blades need room below the core when they are pulled out.
      height: 7.8,
      bottom: { shape: 'dome', depth: 2.3 },
      top: { shape: 'dome', depth: 1.9 },
      flange: { width: 0.28, height: 0.3, bolts: 52 },
      welds: [0.02, 2.6, 5.2],
      nozzles: [
        { angle: 180 * deg, y: 6.9, radius: 0.3, length: 0.6 },
        { angle: 0, y: 6.9, radius: 0.3, length: 0.6 },
        { angle: 285 * deg, y: 1.2, radius: 0.26, length: 0.6 },
      ],
      skirt: { radius: 2.35, bottomY: -5.6 },
    },
    fuel: bwrFuel,
    fuelSites: bwrSites,
    fuelY: 2,
    openBehind: 0.066,
    coreRadius: 2.2,
    rod: { kind: 'blade', length: 3, shaft: 3.6, span: 0.74, thickness: 0.035 },
    rodSites: squareSites(5, bwrPitch * 2, 1.9),
    rodsFrom: 'bottom',
    drives: { y: -2.95, height: 2.3, radius: 0.15, stem: 1.6 },
    barrel: { innerRadius: 2.3, wall: 0.05, topY: 5.6 },
    plateHoles: { grid: 'square', pitch: 0.215, radius: 0.07, within: 2.2 },
  },
  fast: {
    name: 'Wide pool, hexagonal fuel',
    coolant: 'sodium',
    glow: 0.7,
    cut: { centre: 0, sweep: 140 * deg },
    vessel: {
      innerRadius: 3.6,
      wall: 0.1,
      liner: 0.03,
      height: 4.4,
      bottom: { shape: 'dome', depth: 1.5 },
      top: { shape: 'flat', thickness: 0.55 },
      flange: { width: 0.3, height: 0.2, bolts: 60 },
      welds: [0.02, 2.2],
    },
    fuel: fastFuel,
    fuelSites: fastSites,
    fuelY: 0.3,
    coreRadius: 1.8,
    rod: { kind: 'single', length: 1.75, shaft: 2.6, radius: 0.085 },
    rodSites: fastRodSites,
    rodsFrom: 'top',
    rodChannels: true,
    drives: { y: 4.97, height: 1.7, radius: 0.16, stem: 0.8 },
    barrel: { innerRadius: 1.92, wall: 0.06, topY: 2.9 },
    plateHoles: { grid: 'hex', pitch: 0.156, radius: 0.045, within: 1.7 },
  },
  gas: {
    name: 'Flat ended vessel, round fuel',
    coolant: 'co2',
    glow: 0.55,
    cut: quarter,
    vessel: {
      innerRadius: 3.1,
      wall: 0.6,
      liner: 0.04,
      height: 5.4,
      bottom: { shape: 'flat', thickness: 0.7 },
      top: { shape: 'flat', thickness: 0.7 },
      nozzles: [
        { angle: 180 * deg, y: 4.6, radius: 0.34, length: 0.5 },
        { angle: 290 * deg, y: 0.8, radius: 0.34, length: 0.5 },
      ],
    },
    fuel: gasFuel,
    fuelSites: gasSites,
    fuelY: 0.75,
    coreRadius: 2.5,
    rod: { kind: 'single', length: 3.2, shaft: 2.2, radius: 0.075 },
    rodSites: squareSites(3, 1.12, 2.4),
    rodsFrom: 'top',
    drives: { y: 6.14, height: 3.5, radius: 0.2, stem: 0.9 },
    barrel: { innerRadius: 2.62, wall: 0.08, topY: 4.3 },
    plateHoles: { grid: 'square', pitch: 0.28, radius: 0.07, within: 2.45 },
  },
} satisfies Record<string, KitExample>

export type ExampleId = keyof typeof EXAMPLES

/** Lowest and highest points of the assembled example. */
export function extent({ vessel, drives, rodsFrom }: KitExample): { low: number; high: number } {
  const bottom = Math.min(vesselBottom(vessel), vessel.skirt?.bottomY ?? 0)
  const top = vesselTop(vessel)
  if (!drives) return { low: bottom, high: top }
  return rodsFrom === 'top'
    ? { low: bottom, high: Math.max(top, drives.y + drives.height) }
    : { low: Math.min(bottom, drives.y - drives.height), high: top }
}

/** Space left all round a rod in the holes and tubes it passes through. */
export const ROD_CLEARANCE = 0.012

/** Guide tubes above the core are wide enough for the whole rod to rise into them. */
export function guideRadius({ rod }: KitExample): number {
  return Math.max(0.075, rodReach(rod) + ROD_CLEARANCE + 0.01)
}
