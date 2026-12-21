import type { ReactorId, ReactorPhysics } from '../../data/types'
import type { SimulationState } from '../../store/simulation'

/** Temperatures that map to each end of the heat scale, K. */
export interface HeatBand {
  readonly coldK: number
  readonly hotK: number
}

/** Where a temperature falls on the heat scale, from 0 (cool) to 1 (hot). */
export function heatPosition(temperatureK: number, { coldK, hotK }: HeatBand): number {
  if (!Number.isFinite(temperatureK)) return 0
  return Math.min(1, Math.max(0, (temperatureK - coldK) / (hotK - coldK)))
}

/** Where the fuel sits on the heat scale at full power, so that hotter fuel still looks hotter. */
export const FUEL_HEAT_AT_RATED = 0.75

/**
 * The heat scale for one water cooled reactor. Both bands start at the heat sink, where everything
 * settles when there is no power. Water is white hot where it would boil. Fuel is at
 * `FUEL_HEAT_AT_RATED` at full power.
 */
export function heatBands({ thermal }: ReactorPhysics): { coolant: HeatBand; fuel: HeatBand } {
  const coldK = thermal.sinkTemperatureK
  const { cooling, fuel } = thermal
  const coolantHotK =
    cooling.kind === 'loop'
      ? (cooling.saturationTemperatureK ??
        cooling.outletTemperatureK + (cooling.outletTemperatureK - cooling.inletTemperatureK))
      : coldK + 100
  const fuelRatedK = fuel.kind === 'solid' ? fuel.temperatureK : coolantHotK
  return {
    coolant: { coldK, hotK: coolantHotK },
    fuel: { coldK, hotK: coldK + (fuelRatedK - coldK) / FUEL_HEAT_AT_RATED },
  }
}

/** Live values for the scene. Each one is cheap and makes no objects, so parts can call it per frame. */
export interface LiveValues {
  /** All heat made in the core, where 1 is rated power. Drives the core glow. */
  readonly power: () => number
  /** Control bank, 0 is fully in and 1 is fully out. The engine's actual position, not the slider. */
  readonly controlRods: () => number
  /** Shutdown bank, out in normal running. */
  readonly shutdownRods: () => number
  /** Average fuel temperature on the heat scale. */
  readonly fuelHeat: () => number
  /** Water leaving and entering the core, on the heat scale. */
  readonly outletHeat: () => number
  readonly inletHeat: () => number
  /** The water in the vessel as a whole, halfway between inlet and outlet, on the heat scale. */
  readonly waterHeat: () => number
}

/**
 * Reads the latest snapshot each time it is called. Before the first snapshot, or while another
 * reactor's snapshot is still in the store, it gives the values of normal full power running.
 */
export function createLiveValues(
  reactorId: ReactorId,
  physics: ReactorPhysics,
  read: () => SimulationState,
): LiveValues {
  const bands = heatBands(physics)
  const { thermal, referenceInputs } = physics
  const cooling = thermal.cooling.kind === 'loop' ? thermal.cooling : undefined
  const ratedFuelK = thermal.fuel.kind === 'solid' ? thermal.fuel.temperatureK : bands.fuel.hotK
  const ratedOutletK = cooling?.outletTemperatureK ?? bands.coolant.hotK
  const ratedInletK = cooling?.inletTemperatureK ?? bands.coolant.coldK
  const snapshot = () => {
    const state = read()
    return state.reactorId === reactorId ? state.snapshot : null
  }
  const outletK = () => snapshot()?.readouts.coolantOutletTemperature ?? ratedOutletK
  const inletK = () => snapshot()?.readouts.coolantInletTemperature ?? ratedInletK
  return {
    power: () => {
      const now = snapshot()
      return now ? (now.readouts.thermalPowerFraction ?? now.fissionFraction) : 1
    },
    controlRods: () => snapshot()?.rodWithdrawal ?? referenceInputs.rodWithdrawal ?? 1,
    shutdownRods: () => snapshot()?.shutdownRodWithdrawal ?? 1,
    fuelHeat: () => heatPosition(snapshot()?.readouts.fuelTemperature ?? ratedFuelK, bands.fuel),
    outletHeat: () => heatPosition(outletK(), bands.coolant),
    inletHeat: () => heatPosition(inletK(), bands.coolant),
    waterHeat: () => heatPosition((outletK() + inletK()) / 2, bands.coolant),
  }
}
