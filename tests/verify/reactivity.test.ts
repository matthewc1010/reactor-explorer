/**
 * Independent tests for step 1.5, written from docs/SPEC.md section 7, the criteria in ROADMAP.md and
 * the rules in src/data/types.ts before the implementation was read.
 *
 * Every part of the sum acts on the change from the reference point, so by hand:
 *   fuel      = fuelPcmPerK x (fuel temperature - reference)
 *   coolant   = coolantPcmPerK x (average coolant temperature - average of reference inlet and outlet)
 *   moderator = moderatorPcmPerK x (moderator temperature - reference)
 *   void      = voidPcmPerPercent x 100 x (void fraction - reference), because void is stored from 0 to 1
 *   other     = sum of linearPcm x (input - reference input)
 *   rods      = curve(position) - curve(reference position) - shutdown worth that is in the core
 */
import { describe, expect, test } from 'vitest'
import type { CoolantLoopParams, ReactorPhysics } from '../../src/data/types'
import {
  type CoreConditions,
  insertRods,
  reactivityPcm,
  rodWorthPcm,
} from '../../src/physics/reactivity'
import { stubPwr } from './stubFixture'

/** Step 2.1: the frozen Phase 1 stub, which the numbers in these tests use (see stubFixture.ts). */
const pwr = stubPwr

const pwrLoop = pwr.thermal.cooling as CoolantLoopParams

/** Boiling light water: void makes it less reactive. Average coolant (551 + 560) / 2 = 555.5 K. */
const boilingWater: ReactorPhysics = {
  ...pwr,
  feedback: { fuelPcmPerK: -2, coolantPcmPerK: -1, voidPcmPerPercent: -100 },
  thermal: {
    ...pwr.thermal,
    sinkTemperatureK: 310,
    cooling: {
      ...pwrLoop,
      inletTemperatureK: 551,
      outletTemperatureK: 560,
      saturationTemperatureK: 560,
      boiling: { latentHeatJPerKg: 1.5e6, voidFraction: 0.4, exitQuality: 0.14 },
    },
  },
  limits: [],
  referenceInputs: { rodWithdrawal: 0.6, coolantFlow: 1, load: 1 },
}

/** Graphite with boiling water: void makes it more reactive, and the graphite coefficient is positive. */
const graphiteBoiling: ReactorPhysics = {
  ...boilingWater,
  feedback: {
    fuelPcmPerK: -1.2,
    coolantPcmPerK: -0.5,
    moderatorPcmPerK: 6,
    voidPcmPerPercent: 20,
  },
  thermal: {
    ...boilingWater.thermal,
    moderator: {
      temperatureK: 900,
      heatCapacityJPerK: 2e9,
      heatFraction: 0.05,
      cooledBy: 'coolant',
    },
  },
}

/** Heavy water in its own tank, with a liquid zone level. The sign of the coolant part is positive. */
const heavyWater: ReactorPhysics = {
  ...pwr,
  feedback: {
    fuelPcmPerK: -1,
    coolantPcmPerK: 3,
    moderatorPcmPerK: -7,
    linearPcm: { liquidZoneLevel: -600 },
  },
  thermal: {
    ...pwr.thermal,
    moderator: {
      temperatureK: 340,
      heatCapacityJPerK: 1e9,
      heatFraction: 0.05,
      cooledBy: 'own-circuit',
    },
  },
  referenceInputs: { rodWithdrawal: 0.9, liquidZoneLevel: 0.5, coolantFlow: 1, load: 1 },
}

/** Fuel salt: fuel feedback acts on the average coolant temperature, 925 K here. */
const fuelSalt: ReactorPhysics = {
  ...pwr,
  feedback: { fuelPcmPerK: -3, coolantPcmPerK: -2 },
  thermal: {
    ...pwr.thermal,
    fuel: { kind: 'liquid', coreTransitTimeS: 8 },
    cooling: { ...pwrLoop, inletTemperatureK: 900, outletTemperatureK: 950 },
  },
  referenceInputs: { rodWithdrawal: 0.8, coolantFlow: 1, load: 1 },
}

/** Heat pipes: the pipe temperature stands in for the coolant. */
const heatPipes: ReactorPhysics = {
  ...pwr,
  feedback: { fuelPcmPerK: -0.3, coolantPcmPerK: -0.1 },
  thermal: {
    ratedPowerW: 5e6,
    fuel: { kind: 'solid', temperatureK: 1100, heatCapacityJPerK: 1e7, centrelineFactor: 1.5 },
    cooling: {
      kind: 'heat-pipes',
      count: 1000,
      temperatureK: 950,
      heatCapacityJPerK: 1e6,
      maxPowerPerPipeW: 7000,
    },
    sinkTemperatureK: 800,
  },
  referenceInputs: { rodWithdrawal: 0.5, load: 1 },
}

/** Conditions at the reference point, worked out here from the data. */
function atReference(physics: ReactorPhysics): CoreConditions {
  const { fuel, cooling, moderator } = physics.thermal
  const coolant =
    cooling.kind === 'loop'
      ? (cooling.inletTemperatureK + cooling.outletTemperatureK) / 2
      : cooling.temperatureK
  return {
    inputs: physics.referenceInputs,
    rodWithdrawal: physics.referenceInputs.rodWithdrawal!,
    shutdownRodWithdrawal: 1,
    fuelTemperatureK: fuel.kind === 'solid' ? fuel.temperatureK : coolant,
    coolantTemperatureK: coolant,
    ...(moderator && { moderatorTemperatureK: moderator.temperatureK }),
    ...(cooling.kind === 'loop' &&
      cooling.boiling && { voidFraction: cooling.boiling.voidFraction }),
  }
}

const at = (physics: ReactorPhysics, change: Partial<CoreConditions> = {}) =>
  reactivityPcm(physics, { ...atReference(physics), ...change })

const designs = { pwr, boilingWater, graphiteBoiling, heavyWater, fuelSalt, heatPipes }
const everyDesign = Object.entries(designs)
const PARTS = ['rods', 'fuel', 'coolant', 'moderator', 'void', 'other'] as const

describe('rodWorthPcm', () => {
  const N = 200
  const worth = Array.from({ length: N + 1 }, (_, i) => rodWorthPcm(i / N, 1500))
  const slopes = worth.slice(1).map((value, i) => value - worth[i]!)

  test('is zero fully in and the full worth fully out', () => {
    expect(worth[0]).toBeCloseTo(0, 9)
    expect(worth[N]).toBeCloseTo(1500, 9)
  })

  test('always rises', () => {
    for (const slope of slopes) expect(slope).toBeGreaterThan(0)
  })

  test('is steepest in the middle and flattest at the ends', () => {
    const steepest = slopes.indexOf(Math.max(...slopes)) / N
    expect(steepest).toBeGreaterThan(0.45)
    expect(steepest).toBeLessThan(0.55)
    // A straight line would give 1 for both. An S must bend by a clear amount.
    const average = 1500 / N
    expect(Math.max(...slopes)).toBeGreaterThan(1.2 * average)
    expect(slopes[0]).toBeLessThan(0.5 * average)
    expect(slopes[N - 1]).toBeLessThan(0.5 * average)
  })

  test('bends up in the lower half and down in the upper half', () => {
    for (let i = 1; i < N; i++) {
      const bend = slopes[i]! - slopes[i - 1]!
      if (i / N < 0.45) expect(bend).toBeGreaterThan(0)
      if (i / N > 0.55) expect(bend).toBeLessThan(0)
    }
  })

  test('scales with the total worth', () => {
    for (const w of [0.1, 0.5, 0.83]) {
      expect(rodWorthPcm(w, 3000)).toBeCloseTo(2 * rodWorthPcm(w, 1500), 9)
    }
    expect(rodWorthPcm(0.5, 0)).toBeCloseTo(0, 12)
  })
})

describe('at the reference point', () => {
  test.each(everyDesign)('%s: every part and the total are exactly zero', (_name, physics) => {
    const parts = at(physics)
    // Math.abs turns -0 into 0, which is the same number.
    for (const part of [...PARTS, 'total'] as const) expect(Math.abs(parts[part]), part).toBe(0)
  })

  test.each([0, 0.13, 0.37, 0.7, 0.99, 1])('with reference rods at %d', (rodWithdrawal) => {
    const physics = { ...pwr, referenceInputs: { ...pwr.referenceInputs, rodWithdrawal } }
    expect(Math.abs(at(physics).total)).toBe(0)
  })
})

describe('each feedback', () => {
  test('fuel: 100 K hotter gives -2.5 x 100 = -250 pcm in the PWR', () => {
    const parts = at(pwr, { fuelTemperatureK: 1000 })
    expect(parts.fuel).toBeCloseTo(-250, 9)
    expect(parts.total).toBeCloseTo(-250, 9)
    expect(at(pwr, { fuelTemperatureK: 560 }).fuel).toBeCloseTo(850, 9)
  })

  test.each(everyDesign)('%s: hotter fuel always lowers reactivity', (_name, physics) => {
    const reference = atReference(physics)
    // In fuel salt, fuel and coolant are one temperature, so move both.
    const parts = at(physics, {
      fuelTemperatureK: reference.fuelTemperatureK + 50,
      ...(physics.thermal.fuel.kind === 'liquid' && {
        coolantTemperatureK: reference.coolantTemperatureK + 50,
      }),
    })
    expect(parts.fuel).toBeCloseTo(50 * physics.feedback.fuelPcmPerK, 9)
    expect(parts.fuel).toBeLessThan(0)
  })

  test('coolant: acts on the change from the average of inlet and outlet, with the sign in the data', () => {
    // PWR reference average (565.15 + 599.15) / 2 = 582.15 K.
    const parts = at(pwr, { coolantTemperatureK: 592.15 })
    expect(parts.coolant).toBeCloseTo(-300, 9)
    expect(parts.total).toBeCloseTo(-300, 9)
    expect(at(heavyWater, { coolantTemperatureK: 592.15 }).coolant).toBeCloseTo(30, 9)
    expect(at(heatPipes, { coolantTemperatureK: 1000 }).coolant).toBeCloseTo(-5, 9)
  })

  test('fuel salt: 10 K hotter gives -30 pcm from the fuel and -20 pcm from the coolant', () => {
    const parts = at(fuelSalt, { fuelTemperatureK: 935, coolantTemperatureK: 935 })
    expect(parts.fuel).toBeCloseTo(-30, 9)
    expect(parts.coolant).toBeCloseTo(-20, 9)
    expect(parts.total).toBeCloseTo(-50, 9)
  })

  test('moderator: follows the sign in the data', () => {
    expect(at(graphiteBoiling, { moderatorTemperatureK: 950 }).moderator).toBeCloseTo(300, 9)
    expect(at(heavyWater, { moderatorTemperatureK: 350 }).moderator).toBeCloseTo(-70, 9)
    expect(at(heavyWater, { moderatorTemperatureK: 350 }).total).toBeCloseTo(-70, 9)
  })

  test('void: is per 1% of void, with the sign in the data', () => {
    // From 40% to 50% void is 10%: -100 x 10 = -1000 pcm, and +20 x 10 = +200 pcm.
    expect(at(boilingWater, { voidFraction: 0.5 }).void).toBeCloseTo(-1000, 9)
    expect(at(boilingWater, { voidFraction: 0.5 }).total).toBeCloseTo(-1000, 9)
    expect(at(graphiteBoiling, { voidFraction: 0.5 }).void).toBeCloseTo(200, 9)
    // No steam at all: 40% less void.
    expect(at(boilingWater, { voidFraction: 0 }).void).toBeCloseTo(4000, 9)
    expect(at(graphiteBoiling, { voidFraction: 0 }).void).toBeCloseTo(-800, 9)
  })

  test('a reactor without a moderator or void ignores those values', () => {
    const parts = at(pwr, { moderatorTemperatureK: 900, voidFraction: 0.9 })
    expect(Math.abs(parts.moderator)).toBe(0)
    expect(Math.abs(parts.void)).toBe(0)
    expect(Math.abs(parts.total)).toBe(0)
  })

  test('boron: is linear at -8 pcm per ppm, and more boron gives less reactivity', () => {
    const boron = (boronPpm: number) => at(pwr, { inputs: { ...pwr.referenceInputs, boronPpm } })
    expect(boron(900).other).toBeCloseTo(-800, 9)
    expect(boron(600).other).toBeCloseTo(1600, 9)
    expect(boron(1000).total).toBeCloseTo(-1600, 9)
    expect(boron(0).other).toBeCloseTo(6400, 9)
  })

  test('other straight-line inputs use the same rule', () => {
    const inputs = { ...heavyWater.referenceInputs, liquidZoneLevel: 0.7 }
    expect(at(heavyWater, { inputs }).other).toBeCloseTo(-120, 9)
  })

  test('a missing input uses its reference value, and unknown inputs do nothing', () => {
    expect(Math.abs(at(pwr, { inputs: {} }).total)).toBe(0)
    expect(Math.abs(at(pwr, { inputs: { boronPpm: undefined } }).total)).toBe(0)
    expect(Math.abs(at(pwr, { inputs: { liquidZoneLevel: 0.1, load: 0.2 } }).total)).toBe(0)
  })
})

describe('rods', () => {
  const curve = (position: number) => rodWorthPcm(position, 1500)

  test('follow the curve from the reference position, and withdrawing them adds reactivity', () => {
    for (const rodWithdrawal of [0, 0.2, 0.69, 0.71, 1]) {
      const parts = at(pwr, { rodWithdrawal })
      expect(parts.rods).toBeCloseTo(curve(rodWithdrawal) - curve(0.7), 9)
      expect(Math.sign(parts.rods)).toBe(Math.sign(rodWithdrawal - 0.7))
    }
  })

  test('use the real rod position, not the slider', () => {
    // During a SCRAM the slider still says 0.7, but the rods are in.
    const parts = at(pwr, { rodWithdrawal: 0, inputs: { ...pwr.referenceInputs } })
    expect(parts.rods).toBeCloseTo(-curve(0.7), 9)
    const slider = at(pwr, { inputs: { ...pwr.referenceInputs, rodWithdrawal: 0 } })
    expect(Math.abs(slider.rods)).toBe(0)
  })

  test('include the shutdown rods: 5000 pcm when they are fully in', () => {
    expect(at(pwr, { shutdownRodWithdrawal: 0 }).rods).toBeCloseTo(-5000, 9)
    const scrammed = at(pwr, { rodWithdrawal: 0, shutdownRodWithdrawal: 0 })
    expect(scrammed.rods).toBeCloseTo(-5000 - curve(0.7), 9)
    expect(scrammed.total).toBeCloseTo(-5000 - curve(0.7), 9)
  })

  test('shutdown rods only ever take reactivity away as they go in', () => {
    let last = 0
    for (let i = 99; i >= 0; i--) {
      const { rods } = at(pwr, { shutdownRodWithdrawal: i / 100 })
      expect(rods).toBeLessThan(last)
      expect(rods).toBeGreaterThanOrEqual(-5000 - 1e-9)
      last = rods
    }
  })
})

describe('the sum', () => {
  test.each(everyDesign)('%s: the total is the sum of the parts', (_name, physics) => {
    const reference = atReference(physics)
    const parts = at(physics, {
      rodWithdrawal: 0.33,
      shutdownRodWithdrawal: 0.4,
      fuelTemperatureK: reference.fuelTemperatureK + 123,
      coolantTemperatureK: reference.coolantTemperatureK - 17,
      ...(reference.moderatorTemperatureK && {
        moderatorTemperatureK: reference.moderatorTemperatureK + 41,
      }),
      ...(reference.voidFraction && { voidFraction: reference.voidFraction + 0.07 }),
    })
    const sum = PARTS.reduce((total, part) => total + parts[part], 0)
    expect(Number.isFinite(parts.total)).toBe(true)
    expect(parts.total).toBeCloseTo(sum, 8)
  })

  test('does not change its arguments, and gives a new object each time', () => {
    const conditions = Object.freeze(atReference(pwr))
    const before = structuredClone(conditions)
    const first = reactivityPcm(pwr, conditions)
    const second = reactivityPcm(pwr, { ...conditions, fuelTemperatureK: 1000 })
    expect(first).not.toBe(second)
    expect(Math.abs(first.total)).toBe(0)
    expect(conditions).toEqual(before)
  })
})

/**
 * Added after reading the commit under test. The criteria do not name the function that moves the
 * rods, so its name and arguments come from the exports: insertRods(withdrawal, scramTimeS, dtS).
 */
describe('a SCRAM', () => {
  const times = [0.7, 1, 2.5, 3.3, 4, 18]
  const steps = [0.005, 0.01, 1 / 60, 0.03]
  const cases = times.flatMap((scramTimeS) => steps.map((dtS) => ({ scramTimeS, dtS })))

  test.each(cases)('fully in by $scramTimeS s, and not much sooner (step $dtS s)', (c) => {
    let position = 1
    let fullyInAtS = Infinity
    const last = Math.ceil(c.scramTimeS / c.dtS - 1e-9)
    for (let i = 1; i <= last; i++) {
      const next = insertRods(position, c.scramTimeS, c.dtS)
      expect(next).toBeLessThanOrEqual(position)
      expect(next).toBeGreaterThanOrEqual(0)
      position = next
      if (position === 0) fullyInAtS = Math.min(fullyInAtS, i * c.dtS)
    }
    // Exactly zero, so that the full worth goes in. "Fully" inserted means at the end of the time.
    expect(position).toBe(0)
    expect(fullyInAtS).toBeGreaterThan(0.95 * c.scramTimeS)
    expect(insertRods(0, c.scramTimeS, c.dtS)).toBe(0)
  })

  test('puts the full shutdown worth into the stub PWR in 2.5 s, and reactivity only falls', () => {
    let rodWithdrawal = 0.7
    let shutdownRodWithdrawal = 1
    let last = 0
    for (let i = 0; i < 500; i++) {
      rodWithdrawal = insertRods(rodWithdrawal, 2.5, 0.005)
      shutdownRodWithdrawal = insertRods(shutdownRodWithdrawal, 2.5, 0.005)
      const { total } = at(pwr, { rodWithdrawal, shutdownRodWithdrawal })
      expect(total).toBeLessThanOrEqual(last)
      last = total
    }
    expect(last).toBeCloseTo(-5000 - rodWorthPcm(0.7, 1500), 9)
  })
})

/** Added after reading the commit under test. A hidden NaN would look like a steady reactor. */
test('a temperature that is not a number shows up in the total', () => {
  expect(at(pwr, { fuelTemperatureK: NaN }).total).toBeNaN()
  expect(at(pwr, { coolantTemperatureK: NaN }).total).toBeNaN()
  expect(at(pwr, { inputs: { boronPpm: NaN } }).total).toBeNaN()
  expect(at(pwr, { rodWithdrawal: NaN }).total).toBeNaN()
})
