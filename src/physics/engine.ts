import type {
  CoolantLoopParams,
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  ReactorEngine,
  ReactorPhysics,
  ReadoutId,
  ScramState,
  SolidFuelParams,
} from '../data/types'
import { createDecayHeat, createDecayHeatModel, stepDecayHeat } from './decayHeat'
import { createKinetics, maxGrowthRatePerS, neutronSourcePerS, stepKinetics } from './kinetics'
import { netEfficiency } from './power'
import {
  type CoreConditions,
  insertRods,
  type MutableReactivity,
  reactivityPcm,
  referenceConditions,
  updateReactivity,
} from './reactivity'
import {
  createThermalModel,
  createThermalState,
  heatRemovedW,
  heatToCoolantW,
  naturalFlow,
  outletK,
  stepThermal,
} from './thermal'

export { FIXED_STEP_S } from './timestep'

/** Inputs that have a model. Any other input needs a later shared feature (see ROADMAP.md). */
const SUPPORTED_INPUTS: readonly EngineInputId[] = [
  'rodWithdrawal',
  'boronPpm',
  'coolantFlow',
  'inletTemperatureK',
  'load',
]

const SUPPORTED_READOUTS: readonly ReadoutId[] = [
  'thermalPower',
  'thermalPowerFraction',
  'electricalPower',
  'efficiency',
  'reactivity',
  'period',
  'fuelCentrelineTemperature',
  'fuelTemperature',
  'coolantInletTemperature',
  'coolantOutletTemperature',
  'pressure',
  'coolantFlow',
  'decayHeat',
  'boilingMargin',
  'freezingMargin',
]

/**
 * A fixed step is split so that feedback can keep up with a fast rise. In each part, power may grow
 * by at most this many e-folds, and fuel heating may change reactivity by at most this share of beta.
 */
const MAX_GROWTH = 0.05
const MAX_FUEL_FEEDBACK = 0.025
/** The most parts in one step. It only bounds the work: at the limit the result is less exact. */
const MAX_PARTS = 2000

/** A longer period than this counts as steady, s. */
const LONGEST_PERIOD_S = 1e5

/** How fast the turbine stops taking steam after a SCRAM, as a time constant, s. */
const TURBINE_TRIP_TIME_CONSTANT_S = 5

interface SupportedParts {
  readonly fuel: SolidFuelParams
  readonly loop: CoolantLoopParams
}

/** Finds the parts this engine can model, or throws an error that lists what it cannot. */
function supportedParts(physics: ReactorPhysics): SupportedParts {
  const { thermal, feedback, referenceInputs, limits, actions = [], unitCount } = physics
  const { fuel, cooling } = thermal
  const missing: string[] = []
  if (fuel.kind === 'liquid') missing.push('liquid fuel')
  if (cooling.kind === 'heat-pipes') missing.push('heat pipes')
  if (cooling.kind === 'loop' && cooling.boiling) missing.push('boiling coolant')
  if (
    cooling.kind === 'loop' &&
    cooling.flow.mode === 'natural' &&
    referenceInputs.coolantFlow !== undefined
  ) {
    missing.push('a coolant flow control in a loop with no pumps')
  }
  if (thermal.moderator || feedback.moderatorPcmPerK !== undefined) {
    missing.push('a moderator with its own temperature')
  }
  if (feedback.voidPcmPerPercent !== undefined) missing.push('void feedback')
  if (thermal.passiveCooling) missing.push('passive cooling')
  if (unitCount === 2) missing.push('two reactors on one plant')
  for (const action of actions) missing.push(`the demonstration "${action}"`)
  for (const id of Object.keys({ ...referenceInputs, ...feedback.linearPcm })) {
    if (!SUPPORTED_INPUTS.includes(id as EngineInputId)) missing.push(`the input "${id}"`)
  }
  for (const { readout } of limits) {
    if (!SUPPORTED_READOUTS.includes(readout)) missing.push(`a limit on "${readout}"`)
  }
  if (missing.length > 0 || fuel.kind !== 'solid' || cooling.kind !== 'loop') {
    throw new Error(`The engine does not support this design yet. Missing: ${missing.join(', ')}.`)
  }
  return { fuel, loop: cooling }
}

type Mutable<T> = { -readonly [key in keyof T]: T[key] }

export function createEngine(physics: ReactorPhysics): ReactorEngine {
  const { fuel, loop } = supportedParts(physics)
  const { kinetics, rods, feedback, limits, referenceInputs, inputRatesPerS = {} } = physics
  const { ratedPowerW } = physics.thermal

  // The neutron source comes from `kinetics`, which every kinetics step reads. Check it here, so that
  // a bad value fails when the engine is made, not on its first step.
  neutronSourcePerS(kinetics)

  const model = createThermalModel(physics.thermal, fuel, loop)
  const decayModel = createDecayHeatModel(physics.operatingTimeS)
  const decayShare = createDecayHeat(decayModel).total
  const inputIds = Object.keys(referenceInputs) as EngineInputId[]
  const referenceValues = Float64Array.from(inputIds, (id) => referenceInputs[id]!)
  /** Inputs move at a limited speed. One with no limit changes at once. */
  const inputRates = Float64Array.from(inputIds, (id) => inputRatesPerS[id] ?? Infinity)
  const betaPcm = 1e5 * kinetics.beta.reduce((sum, beta) => sum + beta, 0)
  /** Reactivity per joule left in the fuel, pcm/J. */
  const fuelPcmPerJ = Math.abs(feedback.fuelPcmPerK) / fuel.heatCapacityJPerK

  // State. `reset` sets all of it.
  const neutrons = createKinetics(kinetics)
  const temperatures = createThermalState(fuel, loop)
  const decayHeat = createDecayHeat(decayModel)
  /** Where each input is now. */
  const inputs: Partial<Record<EngineInputId, number>> = {}
  /** The same values, and what the controls ask for, in the order of `inputIds`. */
  const positions = new Float64Array(inputIds.length)
  const targets = new Float64Array(inputIds.length)
  const conditions: Mutable<CoreConditions> = { ...referenceConditions(physics), inputs }
  const reactivity: MutableReactivity = { ...reactivityPcm(physics, conditions) }
  // Changing numbers live in an object, not in `let` variables. JavaScript engines update an object
  // field in place, but make a new number object for each change to a captured variable.
  const state = {
    timeS: 0,
    /** Flow that the pumps make, as a fraction of rated. Always 0 in a loop with no pumps. */
    pumpFlow: 0,
    periodS: Infinity,
    /** What a SCRAM has left of the turbine: 1 before it, then falling to 0. */
    turbine: 1,
  }
  let scramState: ScramState | null = null
  /** Every readout in engine units, in the order of SUPPORTED_READOUTS. NaN: does not apply. */
  const values = new Float64Array(SUPPORTED_READOUTS.length)
  const limitIndexes = limits.map((limit) => SUPPORTED_READOUTS.indexOf(limit.readout))

  function reset() {
    Object.assign(neutrons, createKinetics(kinetics))
    Object.assign(temperatures, createThermalState(fuel, loop))
    Object.assign(decayHeat, createDecayHeat(decayModel))
    targets.set(referenceValues)
    positions.set(referenceValues)
    Object.assign(inputs, referenceInputs)
    Object.assign(conditions, referenceConditions(physics), { inputs })
    updateReactivity(reactivity, physics, conditions)
    state.timeS = 0
    state.pumpFlow = loop.flow.mode === 'pumped' ? 1 : 0
    state.periodS = Infinity
    state.turbine = 1
    scramState = null
  }

  /** All heat made in the core as a fraction of rated. At the reference point the two parts add to 1. */
  const heatFraction = () => (1 - decayShare) * neutrons.power + decayHeat.total
  const coreFlow = () => Math.max(state.pumpFlow, naturalFlow(model, heatFraction()))
  const load = () => Math.max(0, inputs.load ?? 1)
  /** Moving the inlet temperature control moves the heat sink by the same amount. */
  const sinkShiftK = () =>
    inputs.inletTemperatureK === undefined
      ? 0
      : inputs.inletTemperatureK - referenceInputs.inletTemperatureK!

  /**
   * Heat leaving for the turbine or, after a SCRAM, the condenser, W. Water colder than the heat sink
   * takes heat back from it, which counts as zero here because it makes no steam.
   */
  const steamHeatW = () =>
    Math.max(0, heatRemovedW(temperatures, model, coreFlow(), load(), sinkShiftK()))

  function scram(cause: ScramState['cause']) {
    scramState ??= { atTimeS: state.timeS, cause }
  }

  function setTargets(newInputs: EngineInputs) {
    for (let i = 0; i < inputIds.length; i++) {
      const value = newInputs[inputIds[i]!]
      if (value === undefined) targets[i] = referenceValues[i]!
      // Skip a value that is not a number, and keep the last good one.
      else if (Number.isFinite(value)) targets[i] = value
    }
  }

  /** Moves every input towards its target. */
  function moveInputs(dtS: number) {
    for (let i = 0; i < inputIds.length; i++) {
      const left = targets[i]! - positions[i]!
      if (left === 0) continue
      const rate = inputRates[i]!
      if (rate === Infinity || Math.abs(left) <= rate * dtS) positions[i] = targets[i]!
      else positions[i] = positions[i]! + Math.sign(left) * rate * dtS
      inputs[inputIds[i]!] = positions[i]!
    }
    if (!scramState && inputs.rodWithdrawal !== undefined) {
      conditions.rodWithdrawal = Math.min(1, Math.max(0, inputs.rodWithdrawal))
    }
  }

  /** The longest time from now that feedback can be held still, s. */
  function longestPartS(): number {
    const growth = maxGrowthRatePerS(kinetics, reactivity.total)
    const heatingW = heatFraction() * ratedPowerW - heatToCoolantW(temperatures, model, coreFlow())
    const feedbackPcmPerS = fuelPcmPerJ * Math.abs(heatingW)
    return Math.min(MAX_GROWTH / growth, (MAX_FUEL_FEEDBACK * betaPcm) / feedbackPcmPerS)
  }

  /** Everything in the reactor moves on together by a short time. */
  function advance(dtS: number) {
    const heatBefore = heatFraction()
    const fissionBefore = neutrons.power
    stepKinetics(neutrons, kinetics, reactivity.total, dtS)
    state.timeS += dtS
    moveInputs(dtS)

    if (scramState) {
      conditions.rodWithdrawal = insertRods(conditions.rodWithdrawal, rods.scramTimeS, dtS)
      conditions.shutdownRodWithdrawal = insertRods(
        conditions.shutdownRodWithdrawal,
        rods.scramTimeS,
        dtS,
      )
      state.turbine = Math.exp(-(state.timeS - scramState.atTimeS) / TURBINE_TRIP_TIME_CONSTANT_S)
    }
    if (loop.flow.mode === 'pumped') {
      const pumpTarget = Math.max(0, inputs.coolantFlow ?? 1)
      state.pumpFlow +=
        (pumpTarget - state.pumpFlow) * -Math.expm1(-dtS / loop.flow.pumpTimeConstantS)
    }

    stepDecayHeat(decayHeat, decayModel, (fissionBefore + neutrons.power) / 2, dtS)
    const heatW = ((heatBefore + heatFraction()) / 2) * ratedPowerW
    stepThermal(temperatures, model, heatW, coreFlow(), load(), sinkShiftK(), dtS)
    conditions.fuelTemperatureK = temperatures.fuelK
    conditions.coolantTemperatureK = temperatures.coolantK
  }

  function updateReadouts() {
    const { fuelK, coolantK, inletK } = temperatures
    const hotK = outletK(temperatures)
    const heatW = heatFraction() * ratedPowerW
    const efficiency = netEfficiency(physics.power, hotK) * state.turbine
    // The same order as SUPPORTED_READOUTS.
    let i = 0
    values[i++] = heatW
    values[i++] = heatFraction()
    values[i++] = steamHeatW() * efficiency
    values[i++] = efficiency
    values[i++] = reactivity.total
    values[i++] = state.periodS
    values[i++] = coolantK + fuel.centrelineFactor * (fuelK - coolantK)
    values[i++] = fuelK
    values[i++] = inletK
    values[i++] = hotK
    values[i++] = loop.pressurePa ?? NaN
    values[i++] = coreFlow()
    values[i++] = decayHeat.total * ratedPowerW
    values[i++] = (loop.saturationTemperatureK ?? NaN) - hotK
    values[i] = inletK - (loop.freezingTemperatureK ?? NaN)
  }

  function checkLimits() {
    for (let i = 0; i < limits.length && !scramState; i++) {
      const { id, direction, scram: level } = limits[i]!
      if (level === undefined) continue
      const value = values[limitIndexes[i]!]!
      if (direction === 'above' ? value > level : value < level) scram(id)
    }
  }

  function step(dtS: number, newInputs: EngineInputs) {
    if (!Number.isFinite(dtS) || dtS < 0) throw new RangeError(`Cannot step by ${dtS} seconds`)
    setTargets(newInputs)
    moveInputs(0)
    updateReactivity(reactivity, physics, conditions)

    const powerBefore = neutrons.power
    let leftS = dtS
    while (leftS > 0) {
      const partS = Math.max(longestPartS(), dtS / MAX_PARTS)
      // Take the last part whole, so that no sliver of time is left by rounding.
      const isLast = partS >= leftS
      advance(isLast ? leftS : partS)
      updateReactivity(reactivity, physics, conditions)
      updateReadouts()
      checkLimits()
      if (isLast) break
      leftS -= partS
    }
    if (dtS > 0) {
      const periodS = dtS / Math.log(neutrons.power / powerBefore)
      state.periodS = Math.abs(periodS) > LONGEST_PERIOD_S ? Infinity : periodS
    }
  }

  function snapshot(): EngineSnapshot {
    const readouts: Partial<Record<ReadoutId, number>> = {}
    updateReadouts()
    SUPPORTED_READOUTS.forEach((id, i) => {
      if (!Number.isNaN(values[i])) readouts[id] = values[i]!
    })
    return {
      timeS: state.timeS,
      readouts,
      reactivityPcm: { ...reactivity },
      fissionFraction: neutrons.power,
      rodWithdrawal: conditions.rodWithdrawal,
      shutdownRodWithdrawal: conditions.shutdownRodWithdrawal,
      turbineFlowFraction: (state.turbine * steamHeatW()) / ratedPowerW,
      scram: scramState && { ...scramState },
      inputs: { ...inputs },
      activeActions: [],
    }
  }

  reset()
  return {
    step,
    scram,
    // Demonstrations are later shared features. A design that has one is refused above.
    setAction: () => {},
    reset,
    snapshot,
  }
}
