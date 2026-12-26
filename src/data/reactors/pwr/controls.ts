import type { ReactorControls } from '../../types'
import { physics } from './physics'

/**
 * Slider ranges, in display units. Each default gives the 100% steady state of the physics reference
 * point. Each range covers `safeInputRanges` in physics.ts, where the reactor settles with no trip,
 * plus room on the side that raises power or removes cooling, so the user can see a warning and a
 * trip. Measured with the 2.1 engine, each input moved alone from full power:
 *
 * - Rods, 0 to 100%: the whole travel is safe. Fully out adds only about 2% power (102%), because
 *   at full power the rods are already nearly all the way out. Rods alone cannot reach a warning.
 * - Boron, 780 to 1300 ppm: the warnings come from the peak on the way, not the settled power. 795 ppm
 *   peaks at about 104.5% (amber) and settles at 102.4% (normal). 790 ppm peaks at about 107% (red)
 *   and settles near 105% (amber), with no trip. 785 ppm or less trips on power within 7 s. 1300 ppm
 *   is a deep shutdown, about 1.5% power.
 * - Coolant flow, 0 to 110%: 92% is amber, 88% red, 85% or less trips on low flow. Pumps off trips
 *   in about 2 s, and natural circulation keeps some water moving. 110% is the top of the safe range.
 * - Inlet, 285 to 322 °C: 290 °C is amber (105% power), 289 °C red, 288 °C or colder trips on power.
 *   322 °C is the top of the safe range, at about 25% power.
 * - Turbine heat demand, 20 to 120%: 107% is amber, 112% red, 115% or more trips on power. 50% settles
 *   at about 61% power and 20% at about 28%. The low end stays at the safe minimum: at 0% no heat
 *   leaves, the water heats until it is about to boil and the reactor trips after about 80 s, and the
 *   physics checks of a long, deep shutdown (2.0 and 2.1) need the lowest settings to settle.
 */
/** The low flow limit from physics.ts, so the flow help text follows its levels. */
const flowLimit = physics.limits.find((limit) => limit.id === 'coolant-flow')
const percent = (fraction: number) => Math.round(fraction * 100)
const flowLevels =
  flowLimit?.scram === undefined
    ? ''
    : ` Below ${percent(flowLimit.amber)}% a warning shows, and below ${percent(flowLimit.scram)}% the reactor trips, so the low end shuts it down.`
/** How fast boron changes here, ppm per second, from physics.ts. */
const boronRate = physics.inputRatesPerS?.boronPpm

const RANGES = {
  rodWithdrawal: { min: 0, max: 100, default: 88, step: 1 },
  boronPpm: { min: 780, max: 1300, default: 800, step: 5 },
  coolantFlow: { min: 0, max: 110, default: 100, step: 1 },
  inletTemperatureK: { min: 285, max: 322, default: 292, step: 1 },
  load: { min: 20, max: 120, default: 100, step: 1 },
} as const

export const controls: ReactorControls = {
  controls: [
    {
      kind: 'slider',
      input: 'rodWithdrawal',
      label: 'Control rods withdrawn',
      unit: '%',
      ...RANGES.rodWithdrawal,
      help: 'Rods absorb neutrons. Push them in to lower power, all the way in to shut the reactor down. At full power they are already nearly all the way out, so pulling them fully out raises power by only about 2%. The fuel and water then warm up or cool down, which stops power at a new level.',
    },
    {
      kind: 'slider',
      input: 'boronPpm',
      label: 'Boron concentration',
      unit: 'ppm',
      ...RANGES.boronPpm,
      help: `Boron dissolved in the water absorbs neutrons. More boron lowers power. Less raises it, and 15 ppm below the normal setting is enough to trip the reactor, so the low end shuts it down.${boronRate === undefined ? '' : ` Here boron changes by ${boronRate} ppm each second, so a big change takes a few minutes.`} In a real plant it takes much longer.`,
    },
    {
      kind: 'slider',
      input: 'coolantFlow',
      label: 'Primary coolant flow',
      unit: '%',
      ...RANGES.coolantFlow,
      help: `How fast the pumps push water through the core. Less flow lets the water get hotter, which lowers power a little.${flowLevels} With the pumps off, natural circulation still moves some water. The pumps take several seconds to change speed.`,
    },
    {
      kind: 'slider',
      input: 'inletTemperatureK',
      label: 'Coolant inlet temperature',
      unit: '°C',
      ...RANGES.inletTemperatureK,
      help: 'Sets how much the steam generators cool the water, which aims the water entering the core at this temperature. The inlet reading settles near it, but not exactly on it, because power changes too: within about half a degree near the normal setting, and about 7 °C below it at the warm end. Warmer water slows the chain reaction, so power falls. Colder water raises power, and at 288 °C or colder the reactor trips.',
    },
    {
      kind: 'slider',
      input: 'load',
      label: 'Turbine heat demand',
      unit: '%',
      ...RANGES.load,
      help: 'How much heat the turbine draws from the reactor water. It does not set reactor power directly. Less demand leaves the water hotter, and hotter water slows the chain reaction, so power falls, but by less than the demand: 50% settles at about 61% power, and 20% at about 28%. More demand raises power, and at about 115% or more power trips the reactor.',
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
      red: 'Coolant flow is close to its trip level. Raise the flow.',
      scram: 'The reactor shut itself down because coolant flow was too low.',
    },
  },
}
