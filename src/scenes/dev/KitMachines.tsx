import { useCallback } from 'react'
import { Pipe, Pump, Turbine, type Getter } from '../shared'
import {
  COLD_FLANGES,
  COLD_OPENINGS,
  COLD_PATH,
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
  return RACK_PIPES.map((pipe, i) => (
    <Pipe
      key={i}
      {...pipe}
      radius={RACK_RADIUS}
      towards={TOWARDS_FRONT}
      getFlow={getFlow}
      getInletTemperature={getTemperature}
      getOutletTemperature={getCooler}
      speed={pipe.coolant === 'co2' || pipe.phase ? 4 : 2}
    />
  ))
}

export function PumpAlone({ getFlow, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  return (
    <Pump
      spec={PUMP}
      cut={PUMP_CUT}
      coolant="light-water"
      getFlow={getFlow}
      getInletTemperature={getCooler}
    />
  )
}

export function TurbineAlone({ getSteam, getTemperature }: MachineProps) {
  const getCooler = useCooler(getTemperature)
  return (
    <Turbine
      spec={TURBINE}
      coolant="light-water"
      phase="steam"
      getFlow={getSteam}
      getInletTemperature={getTemperature}
      getOutletTemperature={getCooler}
    />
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
      <Pipe
        {...shared}
        path={HOT_PATH}
        openings={HOT_OPENINGS}
        flanges={HOT_FLANGES}
        getInletTemperature={getTemperature}
        getOutletTemperature={getCooler}
      />
      <group position={LOOP_PUMP_PLACE}>
        <Pump
          spec={LOOP_PUMP}
          cut={LOOP_PUMP_CUT}
          coolant="light-water"
          getFlow={getFlow}
          getInletTemperature={getCooler}
        />
      </group>
      <Pipe
        {...shared}
        path={COLD_PATH}
        openings={COLD_OPENINGS}
        flanges={COLD_FLANGES}
        getInletTemperature={getCooler}
      />
    </>
  )
}
