import type { ReactorControls } from '../../types'

/**
 * Slider ranges, in display units. Each default gives the 100% steady state of the physics reference
 * point. Each range covers the inputs that settle without a trip, plus room to reach the warning bands.
 *
 * PROVISIONAL: set from the Phase 1 stub physics, because step 2.1 has not yet documented its safe
 * ranges. With the stub, boron at 765 ppm or less, an inlet at 283 °C or less, coolant flow at 10% or
 * less, or a turbine heat demand of 0% trips the reactor, so each range stops just short of those.
 * Update these numbers from the 2.1 safe ranges when it merges.
 */
const RANGES = {
  rodWithdrawal: { min: 0, max: 100, default: 88, step: 1 },
  boronPpm: { min: 770, max: 1200, default: 800, step: 5 },
  coolantFlow: { min: 20, max: 110, default: 100, step: 1 },
  inletTemperatureK: { min: 285, max: 305, default: 292, step: 1 },
  load: { min: 10, max: 110, default: 100, step: 1 },
} as const

export const controls: ReactorControls = {
  controls: [
    {
      kind: 'slider',
      input: 'rodWithdrawal',
      label: 'Control rods withdrawn',
      unit: '%',
      ...RANGES.rodWithdrawal,
      help: 'Rods absorb neutrons. Pull them out to raise power, push them in to lower it. The fuel and water then warm up or cool down, which stops power at a new level.',
    },
    {
      kind: 'slider',
      input: 'boronPpm',
      label: 'Boron concentration',
      unit: 'ppm',
      ...RANGES.boronPpm,
      help: 'Boron dissolved in the water absorbs neutrons. More boron lowers power. Here it mixes in seconds. In a real plant it takes many minutes.',
    },
    {
      kind: 'slider',
      input: 'coolantFlow',
      label: 'Primary coolant flow',
      unit: '%',
      ...RANGES.coolantFlow,
      help: 'How fast the pumps push water through the core. Less flow lets the water get hotter, which lowers power. The pumps take several seconds to change speed.',
    },
    {
      kind: 'slider',
      input: 'inletTemperatureK',
      label: 'Coolant inlet temperature',
      unit: '°C',
      ...RANGES.inletTemperatureK,
      help: 'The temperature of the water as it enters the core. Warmer water slows the chain reaction, so power falls. Colder water raises power.',
    },
    {
      kind: 'slider',
      input: 'load',
      label: 'Turbine heat demand',
      unit: '%',
      ...RANGES.load,
      help: 'How much heat the turbine draws from the reactor water. It does not set reactor power directly. Less demand leaves the water hotter, and hotter water slows the chain reaction, so power falls, but by less than the demand.',
    },
  ],
  readouts: [
    {
      id: 'thermalPower',
      label: 'Thermal power',
      unit: 'MWt',
      decimals: 0,
      help: 'Heat made in the core.',
      trend: true,
    },
    {
      id: 'thermalPowerFraction',
      label: 'Power level',
      unit: '%',
      decimals: 1,
      help: 'Heat made in the core, compared with full power.',
    },
    {
      id: 'electricalPower',
      label: 'Electrical output',
      unit: 'MWe',
      decimals: 0,
      help: 'Electricity sent to the grid.',
    },
    {
      id: 'efficiency',
      label: 'Net efficiency',
      unit: '%',
      decimals: 1,
      help: 'The share of heat that becomes electricity.',
    },
    {
      id: 'reactivity',
      label: 'Reactivity',
      unit: 'pcm',
      decimals: 0,
      help: 'Above zero, power rises. Below zero, power falls.',
    },
    {
      id: 'period',
      label: 'Reactor period',
      unit: 's',
      decimals: 0,
      help: 'The time for power to change by a factor of about 2.7.',
    },
    {
      id: 'fuelCentrelineTemperature',
      label: 'Fuel centre temperature',
      unit: '°C',
      decimals: 0,
      help: 'The hottest part of the fuel.',
      trend: true,
    },
    {
      id: 'coolantInletTemperature',
      label: 'Coolant inlet',
      unit: '°C',
      decimals: 0,
      help: 'Water going into the core.',
    },
    {
      id: 'coolantOutletTemperature',
      label: 'Coolant outlet',
      unit: '°C',
      decimals: 0,
      help: 'Water leaving the core.',
      trend: true,
    },
    {
      id: 'pressure',
      label: 'Primary pressure',
      unit: 'MPa',
      decimals: 1,
      help: 'High pressure stops the water from boiling.',
    },
    {
      id: 'coolantFlow',
      label: 'Core coolant flow',
      unit: '%',
      decimals: 0,
      help: 'Water flowing through the core, compared with full flow. It lags the pumps, and some water keeps flowing by natural circulation when they stop.',
    },
    {
      id: 'boilingMargin',
      label: 'Margin to boiling',
      unit: 'Δ°C',
      decimals: 0,
      help: 'How far the outlet water is below its boiling point.',
    },
    {
      id: 'decayHeat',
      label: 'Decay heat',
      unit: 'MWt',
      decimals: 0,
      help: 'Heat from fission products. It continues after shutdown.',
    },
  ],
  limitMessages: {
    power: {
      amber: 'Power is above its normal limit.',
      red: 'Power is far too high. Insert the rods.',
      scram: 'The reactor shut itself down because power was too high.',
    },
    'fuel-temperature': {
      amber: 'The fuel is getting too hot.',
      red: 'The fuel is close to its limit. Lower the power.',
      scram: 'The reactor shut itself down because the fuel was too hot.',
    },
    'boiling-margin': {
      amber: 'The water leaving the core is getting close to boiling.',
      red: 'The water leaving the core is about to boil.',
      scram: 'The reactor shut itself down because the water was about to boil.',
    },
    'coolant-flow': {
      amber: 'Coolant flow through the core is low, so the water is heating up more.',
      red: 'Coolant flow is far too low to carry the heat away. Raise the flow.',
      scram: 'The reactor shut itself down because coolant flow was too low.',
    },
  },
}
