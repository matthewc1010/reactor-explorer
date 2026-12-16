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

export function heatRemovedW(
  { coolantK }: ThermalState,
  { sinkWPerK, sinkK }: ThermalModel,
  load: number,
  sinkShiftK: number,
): number {
  return sinkWPerK * load * (coolantK - sinkK - sinkShiftK)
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
 * Moves the temperatures on by `dtS` seconds. Changes `state` in place.
 *
 * Backward Euler, with the three equations solved together by hand. It is stable for any step and
 * any flow. Each flow of heat leaves one node and enters the next with the same size, so the
 * heat stored changes by exactly (heat made - heat removed) x time, with the heat removed taken at
 * the end of the step.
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
  const fuelRate = model.fuelJPerK / dtS
  const coolantRate = model.coolantJPerK / dtS
  const loopRate = model.loopJPerK / dtS
  const film = model.filmWPerK * flow ** 0.8
  // Outlet minus inlet is twice (average - inlet).
  const carried = 2 * model.flowWPerK * flow
  const sink = model.sinkWPerK * load
  const sinkK = model.sinkK + sinkShiftK

  // Write the fuel and the inlet in terms of the coolant, then solve for the coolant.
  const fromFuel = film / (fuelRate + film)
  const fromLoop = carried / (loopRate + carried)
  const coolantK =
    (coolantRate * state.coolantK +
      fromFuel * (fuelRate * state.fuelK + heatW) +
      fromLoop * (loopRate * state.inletK + sink * sinkK)) /
    (coolantRate + fromFuel * fuelRate + fromLoop * (loopRate + sink))

  state.fuelK = (fuelRate * state.fuelK + heatW + film * coolantK) / (fuelRate + film)
  state.inletK =
    (loopRate * state.inletK + carried * coolantK - sink * (coolantK - sinkK)) /
    (loopRate + carried)
  state.coolantK = coolantK
}
