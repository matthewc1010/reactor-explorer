import { Vector3 } from 'three'
import type { CoolantId } from '../../data/types'
import {
  pipePath,
  pumpHeight,
  pumpPorts,
  turbineFloor,
  turbineShaftReach,
  type Cut,
  type FlowPath,
  type Phase,
  type PipeOpening,
  type Point3,
  type PumpSpec,
  type Subject,
  type TurbineSpec,
} from '../shared'
import { EXAMPLES, type KitExample } from './examples'

const deg = Math.PI / 180

export interface RackPipe {
  readonly coolant: CoolantId
  readonly phase?: Phase
  readonly path: FlowPath
  readonly openings: readonly PipeOpening[]
  readonly flanges: readonly number[]
  /** Where the label card points. */
  readonly anchor: Point3
}

const RACK: readonly { coolant: CoolantId; phase?: Phase }[] = [
  { coolant: 'light-water' },
  { coolant: 'light-water', phase: 'steam' },
  { coolant: 'co2' },
  { coolant: 'sodium' },
  { coolant: 'lead' },
  { coolant: 'molten-salt' },
]
export const RACK_RADIUS = 0.36

/** Pipes that bend down one inside the other, one for each kind of coolant. */
export const RACK_PIPES: readonly RackPipe[] = RACK.map((kind, i) => {
  const y = 3.1 - i * 1.12
  const x = 4.4 - i * 1.12
  const path = pipePath(
    [
      [-5, y, 0],
      [x, y, 0],
      [x, -4.1, 0],
    ],
    0.95,
  )
  return {
    ...kind,
    path,
    openings: [{ sweep: 150 * deg, from: 0.9, to: path.length - 0.7 }],
    flanges: [0.45],
    anchor: [-2.6, y, 0],
  }
})
export const RACK_SUBJECT: Subject = { centre: [0, -0.3, 0], width: 10.4, height: 8.2 }
export const TOWARDS_FRONT: Point3 = [0, 0.15, 1]

export const PUMP: PumpSpec = {
  pipeRadius: 0.36,
  casingRadius: 0.8,
  outletLength: 0.45,
  outletAngle: 100 * deg,
  motorRadius: 0.62,
  motorHeight: 1.7,
}
export const PUMP_CUT: Cut = { centre: -15 * deg, sweep: 120 * deg }
const pumpSize = pumpHeight(PUMP)
export const PUMP_SUBJECT: Subject = {
  centre: [0, (pumpSize.low + pumpSize.high) / 2, 0],
  width: 2.8,
  height: pumpSize.high - pumpSize.low,
}

export const TURBINE: TurbineSpec = {
  length: 5.2,
  inletRadius: 0.72,
  outletRadius: 1.5,
  stages: 7,
  blades: 26,
  inletPipe: 0.3,
  outletPipe: 0.62,
}
const reach = turbineShaftReach(TURBINE)
export const TURBINE_SUBJECT: Subject = {
  centre: [TURBINE.length / 2, -0.15, 0],
  width: TURBINE.length + reach * 2,
  height: turbineFloor(TURBINE) + 1.9,
}

/** A vessel, a pipe to a pump, and a pipe back. A real plant has a steam generator on the way. */
const base = EXAMPLES.pressurised
const nozzle = { y: 4.75, radius: 0.36, length: 0.75 }
const OUTLET_ANGLE = 152 * deg
const INLET_ANGLE = 118 * deg
export const LOOP_EXAMPLE: KitExample = {
  ...base,
  vessel: {
    ...base.vessel,
    nozzles: [
      { ...nozzle, angle: OUTLET_ANGLE },
      { ...nozzle, angle: INLET_ANGLE },
      { ...nozzle, angle: 285 * deg },
    ],
  },
}
const nozzleEnd = base.vessel.innerRadius + base.vessel.wall + nozzle.length
const out = (angle: number, distance: number, y: number): Point3 => [
  Math.sin(angle) * distance,
  y,
  Math.cos(angle) * distance,
]

export const LOOP_PUMP: PumpSpec = { ...PUMP, outletAngle: INLET_ANGLE + Math.PI }
export const LOOP_PUMP_CUT: Cut = { centre: 58 * deg, sweep: 120 * deg }
const outletReach = Math.hypot(pumpPorts(LOOP_PUMP).outlet[0], pumpPorts(LOOP_PUMP).outlet[2])
const COLD_LENGTH = 1.7
export const LOOP_PUMP_PLACE = out(INLET_ANGLE, nozzleEnd + COLD_LENGTH + outletReach, nozzle.y)
export const TOWARDS_LOOP_VIEW: Point3 = [0.7, 0.2, 0.7]

const pumpInletY = nozzle.y + pumpPorts(LOOP_PUMP).inlet[1]
const lowY = 0.9
export const HOT_PATH = pipePath(
  [
    out(OUTLET_ANGLE, nozzleEnd, nozzle.y),
    out(OUTLET_ANGLE, 8.9, nozzle.y),
    out(OUTLET_ANGLE, 8.9, lowY),
    [LOOP_PUMP_PLACE[0], lowY, LOOP_PUMP_PLACE[2]],
    [LOOP_PUMP_PLACE[0], pumpInletY, LOOP_PUMP_PLACE[2]],
  ],
  0.85,
)
export const COLD_PATH = pipePath(
  [out(INLET_ANGLE, nozzleEnd + COLD_LENGTH, nozzle.y), out(INLET_ANGLE, nozzleEnd, nozzle.y)],
  1,
)
export const HOT_OPENINGS: readonly PipeOpening[] = [
  { sweep: 150 * deg, from: 0.5, to: HOT_PATH.length - 0.35 },
]
export const HOT_FLANGES: readonly number[] = [0.08, HOT_PATH.length - 0.08]
export const COLD_OPENINGS: readonly PipeOpening[] = [
  { sweep: 150 * deg, from: 0.3, to: COLD_PATH.length - 0.3 },
]
/** A point along a path, for a label card to point at. */
function pointOn(path: FlowPath, distance: number): Point3 {
  const place = new Vector3()
  path.at(distance, place, new Vector3())
  return [place.x, place.y, place.z]
}
export const HOT_ANCHOR = pointOn(HOT_PATH, 2.2)
export const COLD_ANCHOR = pointOn(COLD_PATH, COLD_PATH.length / 2)
export const COLD_FLANGES: readonly number[] = [0.08, COLD_PATH.length - 0.08]
export const LOOP_SUBJECT: Subject = { centre: [2.3, 4.7, -2.3], width: 12.4, height: 13.6 }
