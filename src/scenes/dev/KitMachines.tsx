import { useCallback } from 'react'
import { Labelled, Pipe, Pump, Turbine, type Getter } from '../shared'
import { coolantLabel, KIT_LABELS } from './labels'
import {
  COLD_ANCHOR,
  COLD_FLANGES,
  COLD_OPENINGS,
  COLD_PATH,
  HOT_ANCHOR,
  HOT_FLANGES,
  HOT_OPENINGS,
  HOT_PATH,
  LOOP_PUMP,
  LOOP_PUMP_CUT,
  LOOP_PUMP_PLACE,
  PUMP,
  PUMP_CUT,
  RACK_PIPES,
  RACK_RADIUS,
  TOWARDS_FRONT,
  TOWARDS_LOOP_VIEW,
  TURBINE,
} from './machines'

interface MachineProps {
  readonly getFlow: Getter
  readonly getSteam: Getter
  readonly getTemperature: Getter
}

/** How much cooler the flow is at the far end, on the heat scale. */
const COOLING = 0.45
const useCooler = (getTemperature: Getter) =>
  useCallback(() => Math.max(0, getTemperature() - COOLING), [getTemperature])

/** One pipe for each kind of coolant. */
export function PipeRack({ getFlow, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  return RACK.map(({ pipe, anchor, label }) => (
    <Labelled key={label.id} label={label} anchor={anchor}>
      <Pipe
        {...pipe}
        radius={RACK_RADIUS}
        towards={TOWARDS_FRONT}
        getFlow={getFlow}
        getInletTemperature={getTemperature}
        getOutletTemperature={getCooler}
        speed={pipe.coolant === 'co2' || pipe.phase ? 4 : 2}
      />
    </Labelled>
  ))
}

const RACK = RACK_PIPES.map(({ anchor, ...pipe }, i) => ({
  pipe,
  anchor,
  label: coolantLabel(i, pipe.coolant, pipe.phase),
}))

export function PumpAlone({ getFlow, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  return (
    <Labelled label={KIT_LABELS.pump}>
      <Pump
        spec={PUMP}
        cut={PUMP_CUT}
        coolant="light-water"
        getFlow={getFlow}
        getInletTemperature={getCooler}
      />
    </Labelled>
  )
}

export function TurbineAlone({ getSteam, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  return (
    <Labelled label={KIT_LABELS.turbine}>
      <Turbine
        spec={TURBINE}
        coolant="light-water"
        phase="steam"
        getFlow={getSteam}
        getInletTemperature={getTemperature}
        getOutletTemperature={getCooler}
      />
    </Labelled>
  )
}

/** The pipes and the pump of the example loop. The vessel is drawn with the other parts. */
export function LoopPipes({ getFlow, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  const shared = {
    coolant: 'light-water',
    radius: RACK_RADIUS,
    towards: TOWARDS_LOOP_VIEW,
    getFlow,
  } as const
  return (
    <>
      <Labelled label={KIT_LABELS.hotPipe} anchor={HOT_ANCHOR}>
        <Pipe
          {...shared}
          path={HOT_PATH}
          openings={HOT_OPENINGS}
          flanges={HOT_FLANGES}
          getInletTemperature={getTemperature}
          getOutletTemperature={getCooler}
        />
      </Labelled>
      <group position={LOOP_PUMP_PLACE}>
        <Labelled label={KIT_LABELS.pump}>
          <Pump
            spec={LOOP_PUMP}
            cut={LOOP_PUMP_CUT}
            coolant="light-water"
            getFlow={getFlow}
            getInletTemperature={getCooler}
          />
        </Labelled>
      </group>
      <Labelled label={KIT_LABELS.coldPipe} anchor={COLD_ANCHOR}>
        <Pipe
          {...shared}
          path={COLD_PATH}
          openings={COLD_OPENINGS}
          flanges={COLD_FLANGES}
          getInletTemperature={getCooler}
        />
      </Labelled>
    </>
  )
}
