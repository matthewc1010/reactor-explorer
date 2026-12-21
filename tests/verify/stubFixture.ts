/**
 * The Phase 1 stub PWR, for the verifier tests of the shared engine (steps 1.4 to 1.7).
 *
 * Why: those tests check the engine against numbers worked out by hand from the stub values (for
 * example the steady states in the header of engine.test.ts). Step 2.1 gave the PWR its real values,
 * so the tests moved here in step 2.1. Tests that check what the real PWR must do live in pwr.test.ts.
 *
 * `stubPwr` is the builder's frozen copy in src/physics/testing/stubPwr.ts. It was compared with
 * `git show d9109eb:src/data/reactors/pwr/physics.ts` in the 2.1 check: only the header comment, the
 * import path and the export name differ. `PHASE1_STUB` below is my own copy of those d9109eb values,
 * and stubFixture.test.ts checks that the two stay equal, so that a later edit to the builder's copy
 * cannot quietly change the numbers these tests were worked out from.
 *
 * `stubControls` is a frozen copy of the Phase 1 sliders (`git show d9109eb:src/data/reactors/pwr/
 * controls.ts`), because the engine tests take their slider ends and defaults from the controls, and
 * the real PWR controls change in 2.1 (rods default 88%) and 2.5. The readouts and limit words are not
 * copied: no moved test reads them.
 */
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import type { ReactorControls, ReactorData, ReactorPhysics } from '../../src/data/types'
import { stubPwr } from '../../src/physics/testing/stubPwr'

export { stubPwr }

/** The physics values of the Phase 1 stub at d9109eb, copied by hand. */
export const PHASE1_STUB: ReactorPhysics = {
  kinetics: {
    beta: [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
    lambdaPerS: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01],
    promptGenerationTimeS: 2e-5,
  },
  rods: { worthPcm: 1500, shutdownWorthPcm: 5000, scramTimeS: 2.5 },
  feedback: {
    fuelPcmPerK: -2.5,
    coolantPcmPerK: -30,
    linearPcm: { boronPpm: -8 },
  },
  thermal: {
    ratedPowerW: 3400e6,
    fuel: { kind: 'solid', temperatureK: 900, heatCapacityJPerK: 3e7, centrelineFactor: 2.2 },
    cooling: {
      kind: 'loop',
      inletTemperatureK: 565.15,
      outletTemperatureK: 599.15,
      pressurePa: 15.5e6,
      saturationTemperatureK: 618,
      specificHeatJPerKgK: 5700,
      coreHeatCapacityJPerK: 7e7,
      loopTimeS: 10,
      flow: {
        mode: 'pumped',
        pumpTimeConstantS: 10,
        pressureLossPa: 6e5,
        heightM: 10,
        densityDifferenceKgPerM3: 75,
      },
    },
    sinkTemperatureK: 558.15,
  },
  power: {
    cycle: 'steam-rankine',
    carnotFraction: 0.68,
    maxEfficiency: 0.36,
    coldTemperatureK: 303.15,
  },
  limits: [
    {
      id: 'power',
      readout: 'thermalPowerFraction',
      direction: 'above',
      amber: 1.05,
      red: 1.1,
      scram: 1.18,
    },
    {
      id: 'fuel-temperature',
      readout: 'fuelCentrelineTemperature',
      direction: 'above',
      amber: 2300,
      red: 2700,
      scram: 2900,
    },
    {
      id: 'boiling-margin',
      readout: 'boilingMargin',
      direction: 'below',
      amber: 12,
      red: 5,
      scram: 1,
    },
  ],
  operatingTimeS: 3.15e7,
  inputRatesPerS: { rodWithdrawal: 0.02, boronPpm: 2, inletTemperatureK: 1, load: 0.05 },
  referenceInputs: {
    rodWithdrawal: 0.7,
    boronPpm: 800,
    coolantFlow: 1,
    inletTemperatureK: 565.15,
    load: 1,
  },
}

/** The Phase 1 sliders (d9109eb). Readouts and limit words come from the real PWR; no moved test uses them. */
export const stubControls: ReactorControls = {
  ...pwrData.controls,
  controls: [
    {
      kind: 'slider',
      input: 'rodWithdrawal',
      label: 'Control rods withdrawn',
      unit: '%',
      min: 0,
      max: 100,
      default: 70,
      step: 1,
      help: 'Rods absorb neutrons. Pull them out to raise power.',
    },
    {
      kind: 'slider',
      input: 'boronPpm',
      label: 'Boron concentration',
      unit: 'ppm',
      min: 600,
      max: 1000,
      default: 800,
      step: 5,
      help: 'Boron in the water absorbs neutrons. More boron lowers power.',
    },
    {
      kind: 'slider',
      input: 'coolantFlow',
      label: 'Primary coolant flow',
      unit: '%',
      min: 20,
      max: 110,
      default: 100,
      step: 1,
      help: 'How fast the pumps push water through the core.',
    },
    {
      kind: 'slider',
      input: 'inletTemperatureK',
      label: 'Coolant inlet temperature',
      unit: '°C',
      min: 272,
      max: 302,
      default: 292,
      step: 1,
      help: 'The temperature of the water as it enters the core.',
    },
    {
      kind: 'slider',
      input: 'load',
      label: 'Turbine load demand',
      unit: '%',
      min: 20,
      max: 105,
      default: 100,
      step: 1,
      help: 'How much power the turbine asks for.',
    },
  ],
}

/** The stub as a whole reactor, for tests that load a page's data into the store. */
export const stubData: ReactorData = { ...pwrData, physics: stubPwr, controls: stubControls }
