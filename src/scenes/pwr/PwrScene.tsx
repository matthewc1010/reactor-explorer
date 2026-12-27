import type { ReactNode } from 'react'
import { getReactorMeta } from '../../data/catalog'
import { content } from '../../data/reactors/pwr/content'
import { physics } from '../../data/reactors/pwr/physics'
import { useSimulation } from '../../store/simulation'
import {
  Baffle,
  Columns,
  ControlRods,
  CoreBarrel,
  CoreGlow,
  FuelAssemblies,
  GridPlates,
  Labelled,
  labelsFrom,
  RodDrives,
  Stage,
  STAGE_TEXT,
  Vessel,
  type Bore,
  type View,
} from '../shared'
import {
  BARREL,
  CORE_RADIUS,
  CUT,
  DRIVES,
  FLOOR_Y,
  FUEL,
  FUEL_SITES,
  FUEL_Y,
  GUIDE_RADIUS,
  GUIDE_SITES,
  LOWER_COLUMN_RADIUS,
  LOWER_COLUMN_SITES,
  LOWER_CORE_PLATE,
  LOWER_SUPPORT,
  NOZZLES,
  NOZZLE_Y,
  PARTS,
  PITCH,
  PLATE_HOLES,
  ROD,
  ROD_OPENINGS,
  ROD_SITES,
  SEEN_CONTROL_SITES,
  SEEN_SHUTDOWN_SITES,
  SUPPORT_COLUMN_RADIUS,
  SUPPORT_COLUMN_SITES,
  SUPPORT_HOLES,
  UPPER_CORE_PLATE,
  UPPER_SUPPORT,
  vesselSpec,
  WHOLE,
  type PwrPartId,
} from './design'
import { createLiveValues } from './live'

const meta = getReactorMeta('pwr')
const LABELS = labelsFrom(content.components)
const SCENE_LABEL = STAGE_TEXT.sceneLabel
  .replace('{name}', meta.name)
  .replace('{parts}', content.components.map(({ label }) => label).join(', '))

/** The view the page opens with: in front of the cut, a little above the middle. */
const VIEW: View = { azimuth: CUT.centre + 0.3, elevation: 0.24, zoom: 1 }

const live = createLiveValues('pwr', physics, useSimulation.getState)
const VESSEL = vesselSpec(live.outletHeat, live.inletHeat)

/** Outlet nozzles open into the barrel, so the hot water can leave the core. Inlets do not. */
const BARREL_BORES: readonly Bore[] = NOZZLES.filter(({ role }) => role === 'outlet').map(
  ({ angle, radius }) => ({ angle, y: NOZZLE_Y, radius: radius * 0.95 }),
)
const LOWER_PLATES = [LOWER_SUPPORT, LOWER_CORE_PLATE]
const UPPER_PLATES = [UPPER_CORE_PLATE, UPPER_SUPPORT]
const UPPER_COLUMNS = { from: UPPER_CORE_PLATE.y + UPPER_CORE_PLATE.thickness, to: UPPER_SUPPORT.y }

/** The PWR reactor vessel, cut away to show the core, the internals and the control rods. */
export function PwrScene() {
  const lowGraphics = useSimulation((state) => state.view.lowGraphics)
  const showLabels = useSimulation((state) => state.view.showLabels)
  return (
    <Stage
      label={SCENE_LABEL}
      subject={WHOLE}
      view={VIEW}
      facing={CUT.centre}
      lowGraphics={lowGraphics}
      labelMode={showLabels ? 'tags' : 'none'}
      exposeStats
      floorY={FLOOR_Y}
    >
      <Part id="vessel">
        <Vessel spec={VESSEL} cut={CUT} getTemperature={live.waterHeat} segments={72} />
        <Internals />
      </Part>
      <Part id="core">
        <FuelAssemblies
          spec={FUEL}
          sites={FUEL_SITES}
          cut={CUT}
          y={FUEL_Y}
          walled
          coolant={meta.coolant}
          getPower={live.power}
          getTemperature={live.fuelHeat}
        />
      </Part>
      <CoreGlow
        coolant={meta.coolant}
        radius={CORE_RADIUS}
        height={FUEL.height}
        y={FUEL_Y}
        reach={VESSEL.innerRadius}
        cut={CUT}
        getPower={live.power}
      />
      <Part id="control-rods">
        <ControlRods
          spec={ROD}
          sites={SEEN_CONTROL_SITES}
          cut={CUT}
          y={FUEL_Y}
          travel={FUEL.height}
          getWithdrawal={live.controlRods}
        />
        <ControlRods
          spec={ROD}
          sites={SEEN_SHUTDOWN_SITES}
          cut={CUT}
          y={FUEL_Y}
          travel={FUEL.height}
          getWithdrawal={live.shutdownRods}
        />
        <RodDrives sites={ROD_SITES} cut={CUT} {...DRIVES} light />
      </Part>
    </Stage>
  )
}

/** The steel inside the vessel that holds the core and steers the water. */
function Internals() {
  return (
    <>
      <CoreBarrel
        innerRadius={BARREL.innerRadius}
        wall={BARREL.wall}
        bottomY={BARREL.bottomY}
        topY={BARREL.topY}
        ledge={0.14}
        cut={CUT}
        bores={BARREL_BORES}
      />
      <Baffle
        sites={FUEL_SITES}
        pitch={PITCH}
        y={FUEL_Y - 0.1}
        height={FUEL.height + 0.2}
        cut={CUT}
      />
      <GridPlates
        radius={BARREL.innerRadius}
        plates={LOWER_PLATES}
        holes={SUPPORT_HOLES}
        cut={CUT}
      />
      <Columns
        sites={LOWER_COLUMN_SITES}
        from={LOWER_SUPPORT.y + LOWER_SUPPORT.thickness}
        to={LOWER_CORE_PLATE.y}
        radius={LOWER_COLUMN_RADIUS}
        collars={false}
      />
      <GridPlates
        radius={BARREL.innerRadius}
        plates={UPPER_PLATES}
        holes={PLATE_HOLES}
        openings={ROD_OPENINGS}
        cut={CUT}
      />
      <Columns sites={GUIDE_SITES} {...UPPER_COLUMNS} radius={GUIDE_RADIUS} collars={false} />
      <Columns
        sites={SUPPORT_COLUMN_SITES}
        {...UPPER_COLUMNS}
        radius={SUPPORT_COLUMN_RADIUS}
        collars={false}
      />
    </>
  )
}

/**
 * A part with a label from the content file, which the camera can focus on. A part that the content
 * does not name yet is drawn without a label.
 */
function Part({ id, children }: { readonly id: PwrPartId; readonly children: ReactNode }) {
  const label = LABELS.get(id)
  const { focus, anchor } = PARTS[id]
  return label ? (
    <Labelled label={label} focus={focus} anchor={anchor}>
      {children}
    </Labelled>
  ) : (
    children
  )
}
