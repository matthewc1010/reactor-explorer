import type { CoolantId } from '../../data/types'
import type { PartLabel, Phase, Point3 } from '../shared'
import type { KitExample } from './examples'

/**
 * Label words for the dev page only. Each reactor page takes its own words from its content file.
 * Keep every object the same between renders.
 */
export const KIT_LABELS = {
  vessel: {
    id: 'vessel',
    name: 'Reactor vessel',
    line: 'A thick steel tank that holds the core and keeps the coolant in.',
  },
  internals: {
    id: 'internals',
    name: 'Core barrel and plates',
    line: 'Steel parts that hold the fuel in place and steer the coolant through the core.',
  },
  fuel: {
    id: 'fuel',
    name: 'Fuel assemblies',
    line: 'Bundles of fuel pins. Uranium atoms splitting inside them make the heat.',
  },
  rods: {
    id: 'rods',
    name: 'Control rods',
    line: 'They soak up neutrons. Pushing them in slows the chain reaction down.',
  },
  drives: {
    id: 'drives',
    name: 'Rod drives',
    line: 'Motors that move the control rods in and out of the core.',
  },
  hotPipe: {
    id: 'hot-pipe',
    name: 'Hot pipe',
    line: 'Carries hot coolant away from the core. A real plant has a steam generator on the way.',
  },
  pump: {
    id: 'pump',
    name: 'Coolant pump',
    line: 'Pushes the coolant round the loop and back into the core.',
  },
  coldPipe: {
    id: 'cold-pipe',
    name: 'Cold pipe',
    line: 'Brings the cooled coolant back into the vessel.',
  },
  turbine: {
    id: 'turbine',
    name: 'Steam turbine',
    line: 'Steam pushes on rows of blades and spins the shaft, which turns a generator.',
  },
} as const satisfies Record<string, PartLabel>

const COOLANT_LINES: Partial<Record<CoolantId, Omit<PartLabel, 'id'>>> = {
  'light-water': {
    name: 'Water',
    line: 'Ordinary water, kept under high pressure so that it does not boil.',
  },
  co2: {
    name: 'Carbon dioxide gas',
    line: 'A gas coolant. It moves fast and is shown as pale streaks.',
  },
  sodium: {
    name: 'Liquid sodium',
    line: 'A liquid metal that carries heat well without high pressure.',
  },
  lead: {
    name: 'Liquid lead',
    line: 'A heavy liquid metal that flows slowly and boils only when very hot.',
  },
  'molten-salt': {
    name: 'Molten salt',
    line: 'Salt melted into a liquid. It carries heat at high temperature and low pressure.',
  },
}

const STEAM: Omit<PartLabel, 'id'> = {
  name: 'Steam',
  line: 'Water that has boiled. It flows fast and carries heat to the turbine.',
}

/** The label for one pipe of the rack. */
export function coolantLabel(index: number, coolant: CoolantId, phase?: Phase): PartLabel {
  const words = phase === 'steam' ? STEAM : (COOLANT_LINES[coolant] ?? { name: coolant, line: '' })
  return { id: `pipe-${index}`, ...words }
}

const around = (angle: number, radius: number, y: number): Point3 => [
  Math.sin(angle) * radius,
  y,
  Math.cos(angle) * radius,
]

/** Points that the cards point at, placed where each part can be seen from the front. */
export function kitAnchors(example: KitExample) {
  const { vessel, cut, fuel, fuelY, barrel, rod, rodsFrom, drives } = example
  const fuelTop = fuelY + fuel.height
  const rodsY =
    rodsFrom === 'top'
      ? fuelTop + Math.min(rod.length * 0.35, barrel.topY - fuelTop - 0.3)
      : fuelY - 0.5
  return {
    // On the outside wall, just to the side of the cut.
    vessel: around(
      cut.centre + cut.sweep / 2 + 0.3,
      vessel.innerRadius + vessel.wall,
      vessel.height * 0.42,
    ),
    // On the cut face of the barrel.
    internals: around(
      cut.centre - cut.sweep / 2,
      barrel.innerRadius + barrel.wall / 2,
      fuelTop - 0.4,
    ),
    // Where the two cut faces of the core meet.
    fuel: [0, fuelY + fuel.height * 0.42, 0] as Point3,
    rods: [0, rodsY, 0] as Point3,
    drives: drives
      ? ([
          0,
          rodsFrom === 'top' ? drives.y + drives.height * 0.55 : drives.y - drives.height * 0.55,
          0,
        ] as Point3)
      : undefined,
  }
}
