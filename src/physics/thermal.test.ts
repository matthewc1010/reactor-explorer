import { describe, expect, test } from 'vitest'
import { physics as pwr } from '../data/reactors/pwr/physics'
import type { CoolantLoopParams, PumpedFlowParams, SolidFuelParams } from '../data/types'
import {
  createThermalModel,
  createThermalState,
  heatRemovedW,
  naturalFlow,
  outletK,
  stepThermal,
  type ThermalState,
} from './thermal'

const { ratedPowerW, sinkTemperatureK } = pwr.thermal
const fuel = pwr.thermal.fuel as SolidFuelParams
const loop = pwr.thermal.cooling as CoolantLoopParams
const model = createThermalModel(pwr.thermal, fuel, loop)
const riseK = loop.outletTemperatureK - loop.inletTemperatureK
const loopHeatCapacity = (ratedPowerW / riseK) * loop.loopTimeS

/** Steps for 2000 s, or longer with a longer step. Backward Euler settles on the same point. */
function settle(heat: number, flow = 1, load = 1, sinkShiftK = 0, dtS = 0.1): ThermalState {
  const state = createThermalState(fuel, loop)
  for (let i = 0; i < 20_000; i++) {
    stepThermal(state, model, heat * ratedPowerW, flow, load, sinkShiftK, dtS)
  }
  return state
}

function storedHeat({ fuelK, coolantK, inletK }: ThermalState): number {
  return (
    fuel.heatCapacityJPerK * fuelK +
    loop.coreHeatCapacityJPerK * coolantK +
    loopHeatCapacity * inletK
  )
}

describe('lumped thermal model', () => {
  test('holds the reference point', () => {
    const state = settle(1)
    expect(state.fuelK).toBeCloseTo(900, 6)
    expect(state.inletK).toBeCloseTo(565.15, 6)
    expect(outletK(state)).toBeCloseTo(599.15, 6)
    expect(heatRemovedW(state, model, 1, 1, 0) / ratedPowerW).toBeCloseTo(1, 9)
  })

  test.each([
    [0.5, 1, 1, 0],
    [1.1, 1.1, 0.6, 5],
    [0.3, 0.5, 0.6, 0],
  ])('balances heat at power %d, flow %d, load %d, sink shift %d K', (heat, flow, load, shift) => {
    const state = settle(heat, flow, load, shift)
    const coolantReferenceK = (loop.inletTemperatureK + loop.outletTemperatureK) / 2
    const driving = (state.coolantK - sinkTemperatureK - shift) / (coolantReferenceK - 558.15)
    expect(load * driving).toBeCloseTo(heat, 6)
    expect((flow * (outletK(state) - state.inletK)) / riseK).toBeCloseTo(heat, 6)
    expect(state.inletK).toBeGreaterThan(sinkTemperatureK + shift)
    // Heat transfer from the fuel rises with flow to the power 0.8.
    const filmK = ((fuel.temperatureK - coolantReferenceK) * heat) / flow ** 0.8
    expect(state.fuelK - state.coolantK).toBeCloseTo(filmK, 5)
  })

  test.each([
    [1, 0.3, 1, 0],
    [1, 0.7, 1, 0],
    [0.05, 0.08, 1, -10],
    [1.1, 0.5, 1.05, 5],
  ])(
    'at power %d, flow %d, load %d, sink shift %d K the cap holds the inlet at the sink',
    (heat, flow, load, shift) => {
      // Low flow settles slowly, so take longer steps.
      const state = settle(heat, flow, load, shift, 1)
      expect(state.inletK).toBeCloseTo(sinkTemperatureK + shift, 6)
      // All the heat the water can give up, cooling from the outlet to the sink.
      const capK = outletK(state) - sinkTemperatureK - shift
      expect((flow * capK) / riseK).toBeCloseTo(heat, 6)
      expect(heatRemovedW(state, model, flow, load, shift) / ratedPowerW).toBeCloseTo(heat, 6)
      // The plain rule alone would remove more.
      const coolantReferenceK = (loop.inletTemperatureK + loop.outletTemperatureK) / 2
      const driving = (state.coolantK - sinkTemperatureK - shift) / (coolantReferenceK - 558.15)
      expect(load * driving).toBeGreaterThan(heat)
    },
  )

  test.each([0.005, 1, 100])('never makes or loses heat in a step of %d s', (dtS) => {
    const state = createThermalState(fuel, loop)
    for (let i = 0; i < 50; i++) {
      const before = storedHeat(state)
      const heatW = (i % 3) * ratedPowerW
      stepThermal(state, model, heatW, 0.4, 0.7, 3, dtS)
      const gained = (heatW - heatRemovedW(state, model, 0.4, 0.7, 3)) * dtS
      const error = storedHeat(state) - before - gained
      expect(Math.abs(error)).toBeLessThan(1e-12 * storedHeat(state))
    }
  })

  test('works with no flow at all', () => {
    const state = createThermalState(fuel, loop)
    stepThermal(state, model, ratedPowerW, 0, 1, 0, 1)
    expect(state.fuelK).toBeGreaterThan(900)
    for (const value of Object.values(state)) expect(Number.isFinite(value)).toBe(true)
  })
})

describe('heat removed is capped so the water never leaves colder than the sink', () => {
  const coolantReferenceK = (loop.inletTemperatureK + loop.outletTemperatureK) / 2
  /** Flow at which the cap starts to act, at any power with full load: half the rise / sink gap. */
  const capStartFlow = riseK / 2 / (coolantReferenceK - sinkTemperatureK)

  /** A simple repeatable random number generator, so the tests do not change from run to run. */
  function random(seed: number) {
    let x = seed
    return () => {
      x = (x * 1664525 + 1013904223) % 4294967296
      return x / 4294967296
    }
  }

  test('is the smaller of the plain rule and flow x specific heat x (outlet - sink)', () => {
    const next = random(1)
    for (let i = 0; i < 1000; i++) {
      const state = { fuelK: 900, coolantK: 540 + 80 * next(), inletK: 540 + 80 * next() }
      const flow = 1.2 * next()
      const load = 1.1 * next()
      const shift = 20 * next() - 10
      const sinkK = sinkTemperatureK + shift
      const plainW =
        ((ratedPowerW * load) / (coolantReferenceK - 558.15)) * (state.coolantK - sinkK)
      const capW = (ratedPowerW / riseK) * flow * (outletK(state) - sinkK)
      const removedW = heatRemovedW(state, model, flow, load, shift)
      expect(removedW).toBeCloseTo(Math.min(plainW, Math.max(0, capW)), 0)
      expect(removedW).toBeLessThanOrEqual(Math.max(0, capW) * (1 + 1e-12))
    }
  })

  test('does not act at the reference point, where it has 20% to spare', () => {
    const state = createThermalState(fuel, loop)
    const capW = (ratedPowerW / riseK) * (outletK(state) - sinkTemperatureK)
    expect(capW / ratedPowerW).toBeGreaterThan(1.2)
    expect(heatRemovedW(state, model, 1, 1, 0)).toBeCloseTo(ratedPowerW, 0)
    expect(capStartFlow).toBeCloseTo(17 / 24, 12)
  })

  test('starts to act at the flow where the plain rule would cool the inlet below the sink', () => {
    const above = settle(1, capStartFlow + 0.01)
    expect(above.inletK).toBeGreaterThan(sinkTemperatureK + 0.1)
    expect(heatRemovedW(above, model, capStartFlow + 0.01, 1, 0) / ratedPowerW).toBeCloseTo(1, 6)
    const below = settle(1, capStartFlow - 0.01)
    expect(below.inletK).toBeCloseTo(sinkTemperatureK, 6)
  })

  test.each([0, 0.02, 0.1, 0.2, 0.35, 0.5, 0.7, 0.71, 0.75, 0.9, 1, 1.1])(
    'keeps the inlet at or above the sink in steady state at flow %d',
    (flow) => {
      for (const heat of [0.05, 0.5, 1, 1.2]) {
        const state = settle(heat, flow)
        expect(state.inletK).toBeGreaterThanOrEqual(sinkTemperatureK - 1e-9)
      }
    },
  )

  test.each([
    [0.2, 0.005],
    [0.2, 1],
    [0.5, 0.1],
    [0.05, 0.1],
    [0, 0.1],
  ])(
    'keeps the inlet at or above the sink in every step after flow drops to %d (step %d s)',
    (flow, dtS) => {
      const state = createThermalState(fuel, loop)
      let lowestK = Infinity
      for (let i = 0; i < 600 / dtS; i++) {
        // Flow falls over 10 s, and heat with it but more slowly, as after a pump trip.
        const timeS = i * dtS
        const nowFlow = flow + (1 - flow) * Math.max(0, 1 - timeS / 10)
        const heat = 0.3 + 0.7 * Math.exp(-timeS / 60)
        stepThermal(state, model, heat * ratedPowerW, nowFlow, 1, 0, dtS)
        lowestK = Math.min(lowestK, state.inletK)
      }
      expect(lowestK).toBeGreaterThanOrEqual(sinkTemperatureK - 1e-9)
    },
  )

  test('never makes or loses heat while the cap acts or starts and stops', () => {
    const next = random(2)
    let capped = 0
    for (let i = 0; i < 2000; i++) {
      const state = {
        fuelK: 550 + 600 * next(),
        coolantK: 540 + 80 * next(),
        inletK: 540 + 80 * next(),
      }
      const flow = next() < 0.1 ? 0 : 1.2 * next() ** 2
      const load = 1.1 * next()
      const shift = 20 * next() - 10
      const dtS = [0.005, 0.1, 1, 100][i % 4]!
      const heatW = 2 * next() * ratedPowerW
      const before = storedHeat(state)
      stepThermal(state, model, heatW, flow, load, shift, dtS)
      const removedW = heatRemovedW(state, model, flow, load, shift)
      const plainW =
        ((ratedPowerW * load) / (coolantReferenceK - 558.15)) *
        (state.coolantK - sinkTemperatureK - shift)
      if (removedW < plainW - 1) capped++
      const error = storedHeat(state) - before - (heatW - removedW) * dtS
      expect(Math.abs(error)).toBeLessThan(1e-12 * storedHeat(state))
    }
    // Both cases were tested.
    expect(capped).toBeGreaterThan(200)
    expect(capped).toBeLessThan(1800)
  })

  test('the answer has no jump where the cap starts to act', () => {
    // One long step from the reference point gives nearly the steady state at each flow.
    const inlets: number[] = []
    const dFlow = 1e-4
    for (let flow = 0.6; flow <= 0.8; flow += dFlow) {
      const state = createThermalState(fuel, loop)
      stepThermal(state, model, ratedPowerW, flow, 1, 0, 1e4)
      inlets.push(state.inletK)
    }
    // Away from the cap the inlet moves by about 34 K per unit of flow, so no step may be much more.
    for (let i = 1; i < inlets.length; i++) {
      expect(Math.abs(inlets[i]! - inlets[i - 1]!) / dFlow).toBeLessThan(60)
    }
  })

  test.each([0.72, 0.708, 0.69, 0.5, 0.2])(
    'does not ring after flow drops at once to %d: the inlet falls steadily and the cap switches at most once',
    (flow) => {
      const state = createThermalState(fuel, loop)
      let lastK = state.inletK
      let rises = 0
      let switches = 0
      let wasCapped: boolean | undefined
      for (let i = 0; i < 40_000; i++) {
        stepThermal(state, model, ratedPowerW, flow, 1, 0, 0.05)
        if (state.inletK > lastK + 1e-9) rises++
        lastK = state.inletK
        const plainW = model.sinkWPerK * (state.coolantK - sinkTemperatureK)
        const capped = heatRemovedW(state, model, flow, 1, 0) < plainW - 1
        if (wasCapped !== undefined && capped !== wasCapped) switches++
        wasCapped = capped
      }
      expect(rises).toBe(0)
      expect(switches).toBeLessThanOrEqual(1)
      expect(state.inletK).toBeGreaterThanOrEqual(sinkTemperatureK - 1e-9)
    },
  )
})

test('natural circulation: flow cubed = power x buoyancy / pressure loss', () => {
  const flow = loop.flow as PumpedFlowParams
  const ratio = (75 * 9.80665 * 10) / 6e5
  expect(naturalFlow(model, 1) ** 3).toBeCloseTo(ratio, 12)
  expect(naturalFlow(model, 0.05) ** 3).toBeCloseTo(0.05 * ratio, 12)
  expect(naturalFlow(model, 0)).toBe(0)
  expect(flow.heightM).toBe(10)
})
