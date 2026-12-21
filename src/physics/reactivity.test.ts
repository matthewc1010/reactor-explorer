import { describe, expect, test } from 'vitest'
import { REACTOR_DATA } from '../data/reactors'
import { stubPwr as pwr } from './testing/stubPwr'
import type {
  CoolantLoopParams,
  FeedbackParams,
  ReactorPhysics,
  ThermalParams,
} from '../data/types'
import {
  type CoreConditions,
  insertRods,
  reactivityPcm,
  referenceConditions,
  rodWorthPcm,
} from './reactivity'
import { FIXED_STEP_S } from './timestep'

const loop = pwr.thermal.cooling as CoolantLoopParams

function variant(
  thermal: Partial<ThermalParams>,
  feedback: Partial<FeedbackParams> = {},
): ReactorPhysics {
  return {
    ...pwr,
    thermal: { ...pwr.thermal, ...thermal },
    feedback: { ...pwr.feedback, ...feedback },
  }
}

// Test fixtures, not reactor data. The odd numbers are there to provoke rounding errors.
const boilingLoop: CoolantLoopParams = {
  ...loop,
  boiling: { latentHeatJPerKg: 1.5e6, voidFraction: 0.43, exitQuality: 0.14 },
}
const graphite = {
  temperatureK: 823.35,
  heatCapacityJPerK: 1e9,
  heatFraction: 0.05,
  cooledBy: 'coolant',
} as const
const boilingWater = variant({ cooling: boilingLoop }, { voidPcmPerPercent: -140 })
const graphiteBoiling = variant(
  { cooling: boilingLoop, moderator: graphite },
  { voidPcmPerPercent: 25, moderatorPcmPerK: 3.3 },
)
const heatPipes = variant({
  cooling: {
    kind: 'heat-pipes',
    count: 1000,
    temperatureK: 950.1,
    heatCapacityJPerK: 1e5,
    maxPowerPerPipeW: 1e7,
  },
})
const liquidFuel = variant({ fuel: { kind: 'liquid', coreTransitTimeS: 8 } })

const everyReactor: [string, ReactorPhysics][] = [
  ...Object.entries(REACTOR_DATA).map(([id, data]): [string, ReactorPhysics] => [id, data.physics]),
  ['boiling water fixture', boilingWater],
  ['graphite and boiling water fixture', graphiteBoiling],
  ['heat pipe fixture', heatPipes],
  ['liquid fuel fixture', liquidFuel],
]

/** Reactivity with some conditions moved away from the reference point. */
function at(physics: ReactorPhysics, change: Partial<CoreConditions>) {
  return reactivityPcm(physics, { ...referenceConditions(physics), ...change })
}

describe('rod worth', () => {
  const positions = Array.from({ length: 1001 }, (_, i) => i / 1000)

  test('is zero fully in and the full worth fully out', () => {
    expect(rodWorthPcm(0, 1500)).toBe(0)
    expect(rodWorthPcm(1, 1500)).toBe(1500)
    expect(rodWorthPcm(0.5, 1500)).toBeCloseTo(750, 9)
  })

  test('always rises', () => {
    positions.slice(1).forEach((position, i) => {
      expect(rodWorthPcm(position, 1500)).toBeGreaterThan(rodWorthPcm(positions[i]!, 1500))
    })
  })

  test('is S-shaped: steeper up to the middle, then flatter', () => {
    const slopes = positions
      .slice(1)
      .map((position, i) => rodWorthPcm(position, 1) - rodWorthPcm(positions[i]!, 1))
    slopes.slice(1).forEach((slope, i) => {
      if (i + 1 < 500) expect(slope).toBeGreaterThan(slopes[i]!)
      if (i + 1 > 500) expect(slope).toBeLessThan(slopes[i]!)
    })
  })

  test('stays in range if a position is past the end', () => {
    expect(rodWorthPcm(-0.1, 1500)).toBe(0)
    expect(rodWorthPcm(1.1, 1500)).toBe(1500)
  })
})

describe('the reference point', () => {
  test.each(everyReactor)('every part and the total are exactly zero: %s', (_name, physics) => {
    // toEqual tells 0 from -0, so this also keeps "-0 pcm" off the screen.
    expect(reactivityPcm(physics, referenceConditions(physics))).toEqual({
      rods: 0,
      fuel: 0,
      coolant: 0,
      moderator: 0,
      void: 0,
      other: 0,
      total: 0,
    })
  })

  test('has the temperatures, void and rods from the data', () => {
    expect(referenceConditions(graphiteBoiling)).toEqual({
      inputs: pwr.referenceInputs,
      rodWithdrawal: 0.7,
      shutdownRodWithdrawal: 1,
      fuelTemperatureK: 900,
      coolantTemperatureK: (loop.inletTemperatureK + loop.outletTemperatureK) / 2,
      moderatorTemperatureK: 823.35,
      voidFraction: 0.43,
    })
    expect(referenceConditions(heatPipes).coolantTemperatureK).toBe(950.1)
  })
})

describe('each part', () => {
  test('rods: withdrawing adds reactivity, inserting removes it', () => {
    expect(at(pwr, { rodWithdrawal: 0.8 }).rods).toBeGreaterThan(0)
    expect(at(pwr, { rodWithdrawal: 0.6 }).rods).toBeLessThan(0)
    expect(at(pwr, { shutdownRodWithdrawal: 0 }).rods).toBe(-5000)
  })

  test('boron: linear, and more boron gives less reactivity', () => {
    const boron = (boronPpm: number) =>
      at(pwr, { inputs: { ...pwr.referenceInputs, boronPpm } }).other
    expect(boron(801)).toBeCloseTo(-8, 9)
    expect(boron(900)).toBeCloseTo(-800, 9)
    expect(boron(700)).toBeCloseTo(800, 9)
    expect(boron(0)).toBeCloseTo(6400, 9)
  })

  test.each(everyReactor)('fuel: hotter fuel gives less reactivity: %s', (_name, physics) => {
    const reference = referenceConditions(physics)
    const change = (deltaK: number) =>
      at(physics, {
        fuelTemperatureK: reference.fuelTemperatureK + deltaK,
        coolantTemperatureK: reference.coolantTemperatureK + deltaK,
      }).fuel
    // Each design's own coefficient, which must be negative. The stub and its fixtures use -2.5.
    expect(physics.feedback.fuelPcmPerK).toBeLessThan(0)
    expect(change(100)).toBeCloseTo(100 * physics.feedback.fuelPcmPerK, 6)
    expect(change(-100)).toBeCloseTo(-100 * physics.feedback.fuelPcmPerK, 6)
    if (physics !== REACTOR_DATA.pwr?.physics) expect(change(100)).toBeCloseTo(-250, 6)
  })

  test('liquid fuel is at the temperature of the coolant', () => {
    const { coolantTemperatureK } = referenceConditions(liquidFuel)
    const result = at(liquidFuel, {
      fuelTemperatureK: 5000,
      coolantTemperatureK: coolantTemperatureK + 10,
    })
    expect(result.fuel).toBeCloseTo(-25, 9)
    expect(result.coolant).toBeCloseTo(-300, 9)
  })

  test.each([-30, 5])('coolant: follows its sign, %d pcm/K', (coolantPcmPerK) => {
    const physics = variant({}, { coolantPcmPerK })
    const { coolantTemperatureK } = referenceConditions(physics)
    const result = at(physics, { coolantTemperatureK: coolantTemperatureK + 10 })
    expect(result.coolant).toBeCloseTo(10 * coolantPcmPerK, 9)
  })

  test.each([-4, 3.3])('moderator: follows its sign, %d pcm/K', (moderatorPcmPerK) => {
    const physics = variant({ moderator: graphite }, { moderatorPcmPerK })
    const result = at(physics, { moderatorTemperatureK: graphite.temperatureK + 10 })
    expect(result.moderator).toBeCloseTo(10 * moderatorPcmPerK, 9)
  })

  test('void: negative for a boiling water reactor, positive for an RBMK', () => {
    // From 43% to 53% void is 10 steps of 1%.
    expect(at(boilingWater, { voidFraction: 0.53 }).void).toBeCloseTo(-1400, 9)
    expect(at(graphiteBoiling, { voidFraction: 0.53 }).void).toBeCloseTo(250, 9)
  })

  test('the total is the sum of the parts', () => {
    const result = at(graphiteBoiling, {
      inputs: { boronPpm: 750 },
      rodWithdrawal: 0.8,
      shutdownRodWithdrawal: 0.9,
      fuelTemperatureK: 950,
      coolantTemperatureK: 590,
      moderatorTemperatureK: 800,
      voidFraction: 0.5,
    })
    const { rods, fuel, coolant, moderator, other, total } = result
    expect(total).toBeCloseTo(rods + fuel + coolant + moderator + result.void + other, 9)
    for (const part of Object.values(result)) expect(part).not.toBe(0)
  })
})

describe('inputs and conditions that do not apply', () => {
  test('a missing input is at its reference value', () => {
    expect(at(pwr, { inputs: {} }).total).toBe(0)
  })

  test('an input that the reactor does not have is ignored', () => {
    const physics = variant({}, { linearPcm: { boronPpm: -8, liquidZoneLevel: -500 } })
    expect(at(physics, { inputs: { liquidZoneLevel: 1 } }).other).toBe(0)
  })

  test('moderator and void do nothing in a reactor without them', () => {
    const result = at(pwr, { moderatorTemperatureK: 5000, voidFraction: 0.9 })
    expect(result.total).toBe(0)
  })
})

describe('SCRAM', () => {
  test.each([1, 2, 2.5, 3.5, 7.3, 18])(
    'puts every rod fully in within a drop time of %d s, from any position',
    (scramTimeS) => {
      for (const start of [1, 0.7, 0.123]) {
        let position = start
        for (let i = 1; i <= Math.ceil(scramTimeS / FIXED_STEP_S - 1e-9); i++) {
          const next = insertRods(position, scramTimeS, FIXED_STEP_S)
          if (position > 0) expect(next).toBeLessThan(position)
          position = next
        }
        expect(position).toBe(0)
        expect(insertRods(position, scramTimeS, FIXED_STEP_S)).toBe(0)
      }
    },
  )

  test('moves at a steady speed that does not depend on the timestep', () => {
    let position = 1
    for (let i = 0; i < 100; i++) position = insertRods(position, 2.5, 0.005)
    expect(position).toBeCloseTo(0.8, 12)
    expect(insertRods(1, 2.5, 0.5)).toBeCloseTo(0.8, 12)
  })

  test('gives the full shutdown worth, and the worth of the control rods that were out', () => {
    const { scramTimeS, shutdownWorthPcm, worthPcm } = pwr.rods
    let { rodWithdrawal, shutdownRodWithdrawal } = referenceConditions(pwr)
    const out = rodWorthPcm(rodWithdrawal, worthPcm)
    let previous = 0
    for (let i = 0; i < scramTimeS / FIXED_STEP_S; i++) {
      rodWithdrawal = insertRods(rodWithdrawal, scramTimeS, FIXED_STEP_S)
      shutdownRodWithdrawal = insertRods(shutdownRodWithdrawal, scramTimeS, FIXED_STEP_S)
      const { total } = at(pwr, { rodWithdrawal, shutdownRodWithdrawal })
      expect(total).toBeLessThanOrEqual(previous)
      previous = total
    }
    expect(previous).toBe(-out - shutdownWorthPcm)
  })
})
