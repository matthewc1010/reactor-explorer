import type { CoolantLoopParams, SolidFuelParams, ThermalParams } from '../data/types'

/**
 * Three lumped nodes: the fuel, the coolant in the core, and the coolant in the rest of the loop.
 *
 *   fuel:  heat made - heat to the coolant
 *   core:  heat from the fuel - heat carried out by the flow
 *   loop:  heat carried out by the flow - heat removed to the sink
 *
 * Coolant warms evenly through the core, so the outlet is as far above the average as the inlet is
 * below it. The rest of the loop is one mixed volume at the inlet temperature, so a change at the
 * outlet reaches the inlet with a time constant of `loopTimeS` at rated flow.
 *
 * Mass flow x specific heat at rated flow is rated power / temperature rise, so the model needs
 * neither of them alone. The rules are above `ThermalParams` in `src/data/types.ts`.
 */
export interface ThermalState {
  /** Average fuel temperature, K. */
  fuelK: number
  /** Average coolant temperature in the core, K. */
  coolantK: number
  /** Coolant at the core inlet, K. */
  inletK: number
}

export interface ThermalModel {
  readonly fuelJPerK: number
  readonly coolantJPerK: number
  readonly loopJPerK: number
  /** Fuel to coolant at rated flow, W/K. */
  readonly filmWPerK: number
  /** Mass flow x specific heat at rated flow, W/K. */
  readonly flowWPerK: number
  /** Average coolant to heat sink at full load, W/K. */
  readonly sinkWPerK: number
  readonly sinkK: number
  /** Buoyancy at the reference point divided by the pressure loss at rated flow. */
  readonly buoyancyRatio: number
}

/** Standard gravity, m/s2 (ISO 80000-3). */
const GRAVITY = 9.80665

/** For solid fuel and a pumped loop. Every conductance comes from the reference point. */
export function createThermalModel(
  { ratedPowerW, sinkTemperatureK }: ThermalParams,
  fuel: SolidFuelParams,
  loop: CoolantLoopParams,
): ThermalModel {
  const { coolantK } = createThermalState(fuel, loop)
  const flowWPerK = ratedPowerW / (loop.outletTemperatureK - loop.inletTemperatureK)
  const { heightM, densityDifferenceKgPerM3 } = loop.flow
  const buoyancyPa = densityDifferenceKgPerM3 * GRAVITY * heightM
  return {
    fuelJPerK: fuel.heatCapacityJPerK,
    coolantJPerK: loop.coreHeatCapacityJPerK,
    loopJPerK: flowWPerK * loop.loopTimeS,
    filmWPerK: ratedPowerW / (fuel.temperatureK - coolantK),
    flowWPerK,
    sinkWPerK: ratedPowerW / (coolantK - sinkTemperatureK),
    sinkK: sinkTemperatureK,
    buoyancyRatio: loop.flow.mode === 'pumped' ? buoyancyPa / loop.flow.pressureLossPa : 1,
  }
}

/** Temperatures at the reference point. */
export function createThermalState(fuel: SolidFuelParams, loop: CoolantLoopParams): ThermalState {
  return {
    fuelK: fuel.temperatureK,
    coolantK: (loop.inletTemperatureK + loop.outletTemperatureK) / 2,
    inletK: loop.inletTemperatureK,
  }
}

export function outletK({ coolantK, inletK }: ThermalState): number {
  return 2 * coolantK - inletK
}

/**
 * Heat removed to the sink, W.
 *
 * The rule is sink conductance x load x (average coolant - sink). It is capped at
 * mass flow x specific heat x (outlet - sink): that is all the heat the water can give up before it
 * leaves the heat exchanger at the sink temperature. So the water never leaves colder than the sink.
 *
 * When the outlet is colder than the sink, the water cannot give any heat to the sink, so the cap is
 * zero. Heat that flows the other way, from the sink into colder water, keeps the plain rule.
 */
export function heatRemovedW(
  state: ThermalState,
  { sinkWPerK, sinkK, flowWPerK }: ThermalModel,
  flow: number,
  load: number,
  sinkShiftK: number,
): number {
  const toSinkK = sinkK + sinkShiftK
  const plainW = sinkWPerK * load * (state.coolantK - toSinkK)
  const capW = flowWPerK * flow * (outletK(state) - toSinkK)
  return Math.min(plainW, Math.max(0, capW))
}

/** Heat from the fuel to the coolant, W. It rises with flow to the power 0.8 (Dittus-Boelter). */
export function heatToCoolantW(
  { fuelK, coolantK }: ThermalState,
  { filmWPerK }: ThermalModel,
  flow: number,
): number {
  return filmWPerK * flow ** 0.8 * (fuelK - coolantK)
}

/** Flow from buoyancy alone, as a fraction of rated. `heatFraction` includes decay heat. */
export function naturalFlow({ buoyancyRatio }: ThermalModel, heatFraction: number): number {
  return Math.cbrt(heatFraction * buoyancyRatio)
}

/**
 * Heat removed is a straight line in (coolant, inlet) on each of its three pieces:
 * `a` x coolant + `b` x inlet + `c`, W.
 */
interface RemovalPiece {
  a: number
  b: number
  c: number
}

/** Work space for `stepThermal`, so that a step makes no new objects. */
const piece: RemovalPiece = { a: 0, b: 0, c: 0 }
const trial: ThermalState = { fuelK: 0, coolantK: 0, inletK: 0 }

/**
 * Moves the temperatures on by `dtS` seconds. Changes `state` in place.
 *
 * Backward Euler, with the three equations solved together by hand. It is stable for any step and
 * any flow. Each flow of heat leaves one node and enters the next with the same size, so the
 * heat stored changes by exactly (heat made - heat removed) x time, with the heat removed taken at
 * the end of the step.
 *
 * Heat removed has three pieces (see `heatRemovedW`): the plain rule, the cap, and zero. The step
 * solves the equations with each piece and keeps the answer whose piece is the one `heatRemovedW`
 * picks at the new temperatures. Where two pieces meet they give the same heat, so the answer moves
 * smoothly from one piece to the next with no jump.
 */
export function stepThermal(
  state: ThermalState,
  model: ThermalModel,
  heatW: number,
  flow: number,
  load: number,
  sinkShiftK: number,
  dtS: number,
): void {
  if (dtS <= 0) return
  const sink = model.sinkWPerK * load
  const sinkK = model.sinkK + sinkShiftK
  const flowWPerK = model.flowWPerK * flow

  let bestFuelK = 0
  let bestCoolantK = 0
  let bestInletK = 0
  let bestError = Infinity
  for (let i = 0; i < 3 && bestError > 0; i++) {
    if (i === 0) {
      // The plain rule: sink x (coolant - sink temperature).
      piece.a = sink
      piece.b = 0
      piece.c = -sink * sinkK
    } else if (i === 1) {
      // The cap: mass flow x specific heat x (2 x coolant - inlet - sink temperature).
      piece.a = 2 * flowWPerK
      piece.b = -flowWPerK
      piece.c = -flowWPerK * sinkK
    } else {
      piece.a = 0
      piece.b = 0
      piece.c = 0
    }
    solveStep(state, model, heatW, flow, piece, dtS, trial)
    const pieceW = piece.a * trial.coolantK + piece.b * trial.inletK + piece.c
    const error = Math.abs(pieceW - heatRemovedW(trial, model, flow, load, sinkShiftK))
    if (error < bestError) {
      bestError = error
      bestFuelK = trial.fuelK
      bestCoolantK = trial.coolantK
      bestInletK = trial.inletK
    }
  }
  state.fuelK = bestFuelK
  state.coolantK = bestCoolantK
  state.inletK = bestInletK
}

/** One backward Euler step with heat removed given by one straight-line piece. Writes `out`. */
function solveStep(
  state: ThermalState,
  model: ThermalModel,
  heatW: number,
  flow: number,
  { a, b, c }: RemovalPiece,
  dtS: number,
  out: ThermalState,
): void {
  const fuelRate = model.fuelJPerK / dtS
  const coolantRate = model.coolantJPerK / dtS
  const loopRate = model.loopJPerK / dtS
  const film = model.filmWPerK * flow ** 0.8
  // Outlet minus inlet is twice (average - inlet).
  const carried = 2 * model.flowWPerK * flow

  // Write the fuel and the inlet in terms of the coolant, then solve for the coolant.
  //   fuel:  fuelRate (fuel' - fuel) = heat - film (fuel' - coolant')
  //   loop:  loopRate (inlet' - inlet) = carried (coolant' - inlet') - (a coolant' + b inlet' + c)
  const fromFuel = film / (fuelRate + film)
  const inletDivisor = loopRate + carried + b
  const inletFixed = (loopRate * state.inletK - c) / inletDivisor
  const inletPerCoolant = (carried - a) / inletDivisor
  const coolantK =
    (coolantRate * state.coolantK +
      fromFuel * (fuelRate * state.fuelK + heatW) +
      carried * inletFixed) /
    (coolantRate + fromFuel * fuelRate + carried * (1 - inletPerCoolant))

  out.fuelK = (fuelRate * state.fuelK + heatW + film * coolantK) / (fuelRate + film)
  out.inletK = inletFixed + inletPerCoolant * coolantK
  out.coolantK = coolantK
}
