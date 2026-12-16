import type { ReactorPhysics } from '../../types'

/**
 * STUB for Phase 1. Typical values for a large four-loop PWR, all approximate.
 * Step 2.1 replaces them with sourced values.
 */
export const physics: ReactorPhysics = {
  kinetics: {
    // U-235, thermal fission, six groups (Keepin).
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
  // Boron is much faster than in a real plant, so that the user can see it work.
  inputRatesPerS: { rodWithdrawal: 0.02, boronPpm: 2, inletTemperatureK: 1, load: 0.05 },
  referenceInputs: {
    rodWithdrawal: 0.7,
    boronPpm: 800,
    coolantFlow: 1,
    inletTemperatureK: 565.15,
    load: 1,
  },
}
