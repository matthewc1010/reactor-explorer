import { useMemo } from 'react'
import {
  Columns,
  ControlRods,
  CoreBarrel,
  CoreGlow,
  FuelAssemblies,
  GridPlate,
  Labelled,
  NO_CUT,
  RodChannels,
  RodDrives,
  rodOpening,
  Vessel,
  type Bore,
  type Getter,
  type Site,
} from '../shared'
import { keepOutsideCut } from '../shared/cut'
import { guideRadius, ROD_CLEARANCE, type KitExample } from './examples'
import { KIT_LABELS, kitAnchors } from './labels'
import { partSubject } from './subjects'

export type PartId = 'all' | 'vessel' | 'fuel' | 'rods'

interface KitPartsProps {
  readonly example: KitExample
  readonly part: PartId
  readonly getPower: Getter
  readonly getTemperature: Getter
  readonly getWithdrawal: Getter
}

/** One part of an example on its own, or all of them together. */
export function KitParts({
  example,
  part,
  getPower,
  getTemperature,
  getWithdrawal,
}: KitPartsProps) {
  const { vessel, fuel, cut, barrel, fuelY, coreRadius, coolant, drives, rodsFrom } = example
  const showVessel = part === 'all' || part === 'vessel'
  const showFuel = part === 'all' || part === 'fuel'
  const showRods = part === 'all' || part === 'rods'
  const fitting = fuel.fitting ?? 0.22

  const bores = useMemo(
    (): Bore[] =>
      (vessel.nozzles ?? [])
        .filter(({ y, radius }) => y + radius < barrel.topY)
        .map(({ angle, y, radius }) => ({ angle, y, radius: radius * 0.95 })),
    [vessel, barrel],
  )
  // The plate that the rods pass through on their way into the core has a hole for each one.
  const openings = useMemo(
    () => example.rodSites.map((site) => rodOpening(example.rod, site, ROD_CLEARANCE)),
    [example],
  )
  // Guide tubes stand behind the cut, so that they do not hide the rods on its faces.
  const guides = useMemo(
    () =>
      keepOutsideCut(
        example.rodSites.map(([x, z]): Site => [x, z]),
        { centre: cut.centre, sweep: cut.sweep },
      ).filter(([x, z]) => {
        const probe = keepOutsideCut(
          [
            [x + 0.05, z],
            [x, z + 0.05],
          ],
          cut,
        )
        return probe.length === 2
      }),
    [example, cut],
  )

  const anchors = useMemo(() => kitAnchors(example), [example])
  const focus = useMemo(
    () => ({
      vessel: partSubject(example, 'vessel'),
      fuel: partSubject(example, 'fuel'),
      rods: partSubject(example, 'rods'),
    }),
    [example],
  )

  return (
    <>
      {showVessel && (
        <Labelled label={KIT_LABELS.vessel} focus={focus.vessel} anchor={anchors.vessel}>
          <Vessel spec={vessel} cut={cut} getTemperature={getTemperature} />
        </Labelled>
      )}
      {showVessel && (
        <Labelled label={KIT_LABELS.internals} anchor={anchors.internals}>
          <CoreBarrel
            innerRadius={barrel.innerRadius}
            wall={barrel.wall}
            bottomY={fuelY - fitting - 0.3}
            topY={barrel.topY}
            ledge={vessel.innerRadius - barrel.innerRadius - barrel.wall > 0.4 ? 0.08 : 0.14}
            cut={cut}
            bores={bores}
          />
          <GridPlate
            radius={barrel.innerRadius}
            y={fuelY - fitting - 0.28}
            thickness={0.26}
            holes={example.plateHoles}
            openings={rodsFrom === 'bottom' ? openings : undefined}
            cut={cut}
          />
          <GridPlate
            radius={barrel.innerRadius}
            y={fuelY + fuel.height + fitting + 0.05}
            thickness={0.12}
            holes={example.plateHoles}
            openings={rodsFrom === 'top' ? openings : undefined}
            cut={cut}
          />
          {rodsFrom === 'top' && (
            <Columns
              sites={guides}
              from={fuelY + fuel.height + fitting + 0.17}
              to={barrel.topY - 0.1}
              radius={guideRadius(example)}
            />
          )}
        </Labelled>
      )}
      {showFuel && (
        <Labelled label={KIT_LABELS.fuel} focus={focus.fuel} anchor={anchors.fuel}>
          {example.rodChannels && (
            <RodChannels fuel={fuel} sites={example.rodSites} cut={cut} y={fuelY} />
          )}
          <FuelAssemblies
            spec={fuel}
            sites={example.fuelSites}
            cut={cut}
            y={fuelY}
            openBehind={example.openBehind}
            coolant={coolant}
            getPower={getPower}
            getTemperature={getTemperature}
          />
        </Labelled>
      )}
      {(showFuel || part === 'vessel') && (
        <CoreGlow
          coolant={coolant}
          radius={coreRadius}
          height={fuel.height}
          y={fuelY}
          reach={part === 'fuel' ? coreRadius * 1.25 : vessel.innerRadius}
          cut={cut}
          getPower={getPower}
          strength={example.glow * (part === 'vessel' ? 0.4 : 1)}
        />
      )}
      {showRods && (
        <Labelled label={KIT_LABELS.rods} focus={focus.rods} anchor={anchors.rods}>
          <ControlRods
            spec={example.rod}
            sites={example.rodSites}
            cut={part === 'rods' ? NO_CUT : cut}
            y={fuelY}
            travel={fuel.height}
            from={rodsFrom}
            getWithdrawal={getWithdrawal}
          />
        </Labelled>
      )}
      {showRods && part !== 'rods' && drives && (
        <Labelled label={KIT_LABELS.drives} anchor={anchors.drives}>
          <RodDrives sites={example.rodSites} cut={cut} from={rodsFrom} {...drives} />
        </Labelled>
      )}
    </>
  )
}
