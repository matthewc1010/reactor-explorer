import type { DisplayUnit, EngineInputId, ReadoutId } from './types'

const KELVIN_OFFSET = 273.15

/** display = engine * scale + offset */
const CONVERSIONS: Readonly<Record<DisplayUnit, { scale: number; offset: number }>> = {
  '%': { scale: 100, offset: 0 },
  '°C': { scale: 1, offset: -KELVIN_OFFSET },
  'Δ°C': { scale: 1, offset: 0 },
  MPa: { scale: 1e-6, offset: 0 },
  MWt: { scale: 1e-6, offset: 0 },
  MWe: { scale: 1e-6, offset: 0 },
  kWt: { scale: 1e-3, offset: 0 },
  kWe: { scale: 1e-3, offset: 0 },
  pcm: { scale: 1, offset: 0 },
  ppm: { scale: 1, offset: 0 },
  s: { scale: 1, offset: 0 },
  '°': { scale: 180, offset: 0 },
  pipes: { scale: 1, offset: 0 },
}

/** Convert an engine value to the unit the user sees. */
export function toDisplay(value: number, unit: DisplayUnit): number {
  const { scale, offset } = CONVERSIONS[unit]
  return value * scale + offset
}

/** Convert a value the user set to the unit the engine uses. */
export function toEngine(value: number, unit: DisplayUnit): number {
  const { scale, offset } = CONVERSIONS[unit]
  return (value - offset) / scale
}

const POWER_UNITS = ['MWt', 'kWt'] as const

/** Units that make sense for each input. The validator rejects the rest. */
export const INPUT_UNITS: Readonly<Record<EngineInputId, readonly DisplayUnit[]>> = {
  rodWithdrawal: ['%', '°'],
  boronPpm: ['ppm'],
  coolantFlow: ['%'],
  intermediateFlow: ['%'],
  feedwaterFlow: ['%'],
  inletTemperatureK: ['°C'],
  feedwaterTemperatureK: ['°C'],
  load: ['%'],
  liquidZoneLevel: ['%'],
  pebbleCirculation: ['%'],
  failedHeatPipes: ['pipes'],
}

/** Units that make sense for each readout. A margin is a difference, so it must not use °C. */
export const READOUT_UNITS: Readonly<Record<ReadoutId, readonly DisplayUnit[]>> = {
  thermalPower: POWER_UNITS,
  thermalPowerFraction: ['%'],
  electricalPower: ['MWe', 'kWe'],
  efficiency: ['%'],
  reactivity: ['pcm'],
  period: ['s'],
  fuelCentrelineTemperature: ['°C'],
  fuelTemperature: ['°C'],
  coolantInletTemperature: ['°C'],
  coolantOutletTemperature: ['°C'],
  moderatorTemperature: ['°C'],
  pressure: ['MPa'],
  coolantFlow: ['%'],
  voidFraction: ['%'],
  decayHeat: POWER_UNITS,
  boilingMargin: ['Δ°C'],
  freezingMargin: ['Δ°C'],
  heatPipeLoad: ['%'],
}
