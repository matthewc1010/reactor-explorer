import type { EngineInputId, ReactorData, ReadoutId, ScramState } from '../../data/types'
import { type Status, trackPlantStatus } from '../../ui/status'

/** How fast the sample inputs follow the sliders, per second, in engine units. */
const RATES: Readonly<Partial<Record<EngineInputId, number>>> = {
  rodWithdrawal: 0.02,
  boronPpm: 5,
  inletTemperatureK: 1,
  load: 0.05,
}
const SCRAM_RATE = 0.4
/** Power change for a full rod stroke, and per ppm of boron. Made up, but the right way round. */
const ROD_GAIN = 0.7
const BORON_GAIN = 0.0005

/**
 * The reference point of the reactor, from its physics data, so that the sample sits at 100% and
 * inside every limit at the default inputs. The fallbacks are for a design without a coolant loop or
 * solid fuel, which the sample does not try to describe.
 */
function referenceOf({ referenceInputs, thermal }: ReactorData['physics']) {
  const loop = thermal.cooling.kind === 'loop' ? thermal.cooling : undefined
  const inletK = loop?.inletTemperatureK ?? 565
  const outletK = loop?.outletTemperatureK ?? inletK + 30
  const averageK = (inletK + outletK) / 2
  const fuelRiseK =
    thermal.fuel.kind === 'solid'
      ? thermal.fuel.centrelineFactor * (thermal.fuel.temperatureK - averageK)
      : 0
  return {
    rods: referenceInputs.rodWithdrawal ?? 1,
    boronPpm: referenceInputs.boronPpm ?? 0,
    inletK,
    riseK: outletK - inletK,
    fuelRiseK,
    pressurePa: loop?.pressurePa ?? 15.5e6,
    saturationK: loop?.saturationTemperatureK ?? outletK + 20,
  }
}

export interface SampleSignal {
  timeS(): number
  /** Goes up by one at each reset. */
  run(): number
  readout(id: ReadoutId): number | undefined
  /** Where an input really is, which lags the slider. */
  actual(id: EngineInputId): number | undefined
  /** The same object until the status changes. */
  status(): Status
  setInput(id: EngineInputId, value: number): void
  /** Zero pauses it. */
  setSpeed(speed: number): void
  scram(): void
  reset(): void
  step(elapsedS: number): void
}

/**
 * Made-up numbers that move, to try the components with. This is not physics. The real engine takes
 * over in step 1.7. The values are in engine units, like an engine snapshot.
 */
export function createSampleSignal({ physics, controls }: ReactorData): SampleSignal {
  type Inputs = Partial<Record<EngineInputId, number>>
  let timeS = 0
  let run = 1
  let speed = 1
  let scram: ScramState | null = null
  let targets: Inputs = { ...physics.referenceInputs }
  let actual: Inputs = { ...physics.referenceInputs }
  const readouts: Partial<Record<ReadoutId, number>> = { thermalPowerFraction: 1 }
  const trackStatus = trackPlantStatus(physics.limits, controls.limitMessages)
  let status: Status
  const reference = referenceOf(physics)

  function moveInputs(dtS: number) {
    for (const id of Object.keys(targets) as EngineInputId[]) {
      const inScram = scram !== null && id === 'rodWithdrawal'
      const target = inScram ? 0 : targets[id]!
      const most = (inScram ? SCRAM_RATE : (RATES[id] ?? Infinity)) * dtS
      const gap = target - actual[id]!
      // At a standstill `most` can be NaN (Infinity x 0), and then nothing moves.
      if (Math.abs(gap) <= most) actual[id] = target
      else if (most > 0) actual[id]! += Math.sign(gap) * most
    }
  }

  function step(elapsedS: number) {
    const dtS = elapsedS * speed
    timeS += dtS
    moveInputs(dtS)
    const { rodWithdrawal = reference.rods, boronPpm = reference.boronPpm } = actual
    const { coolantFlow = 1, load = 1, inletTemperatureK = reference.inletK } = actual

    // 100% at the reference inputs. Rods fully out from the PWR's 88% gives about 108%, past the
    // red line, and rods fully in about 38%.
    const wave = 0.008 * Math.sin(timeS / 3) + 0.004 * Math.sin(timeS / 1.1)
    const goal = scram
      ? 0.05
      : 1 +
        ROD_GAIN * (rodWithdrawal - reference.rods) -
        BORON_GAIN * (boronPpm - reference.boronPpm) +
        wave
    const before = readouts.thermalPowerFraction ?? 1
    const power = before + (goal - before) * (1 - Math.exp(-dtS / 1.5))

    readouts.thermalPowerFraction = power
    readouts.thermalPower = power * physics.thermal.ratedPowerW
    readouts.efficiency = scram ? 0 : 0.33
    readouts.electricalPower = readouts.thermalPower * readouts.efficiency * load
    readouts.reactivity = (goal - power) * 1000
    if (dtS > 0) readouts.period = power === before ? Infinity : (power * dtS) / (power - before)
    readouts.coolantFlow = coolantFlow
    readouts.coolantInletTemperature = inletTemperatureK
    readouts.coolantOutletTemperature = inletTemperatureK + (reference.riseK * power) / coolantFlow
    readouts.fuelCentrelineTemperature =
      (inletTemperatureK + readouts.coolantOutletTemperature) / 2 + reference.fuelRiseK * power
    readouts.pressure = reference.pressurePa
    readouts.boilingMargin = reference.saturationK - readouts.coolantOutletTemperature
    // decayHeat is left out, to show a missing value.
    status = trackStatus({ scram, readouts }, performance.now())
  }

  step(0)
  return {
    timeS: () => timeS,
    run: () => run,
    readout: (id) => readouts[id],
    actual: (id) => actual[id],
    status: () => status,
    setInput: (id, value) => {
      targets[id] = value
    },
    setSpeed: (next) => {
      speed = next
    },
    scram: () => {
      scram ??= { atTimeS: timeS, cause: 'manual' }
    },
    reset: () => {
      timeS = 0
      run++
      scram = null
      targets = { ...physics.referenceInputs }
      actual = { ...physics.referenceInputs }
      readouts.thermalPowerFraction = 1
    },
    step,
  }
}
