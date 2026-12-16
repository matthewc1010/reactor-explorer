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

function settle(heat: number, flow = 1, load = 1, sinkShiftK = 0): ThermalState {
  const state = createThermalState(fuel, loop)
  for (let i = 0; i < 20_000; i++) {
    stepThermal(state, model, heat * ratedPowerW, flow, load, sinkShiftK, 0.1)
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
    expect(heatRemovedW(state, model, 1, 0) / ratedPowerW).toBeCloseTo(1, 9)
  })

  test.each([
    [0.5, 1, 1, 0],
    [1, 0.3, 1, 0],
    [1.1, 1.1, 0.6, 5],
    [0.05, 0.08, 1, -10],
  ])('balances heat at power %d, flow %d, load %d, sink shift %d K', (heat, flow, load, shift) => {
    const state = settle(heat, flow, load, shift)
    const coolantReferenceK = (loop.inletTemperatureK + loop.outletTemperatureK) / 2
    const driving = (state.coolantK - sinkTemperatureK - shift) / (coolantReferenceK - 558.15)
    expect(load * driving).toBeCloseTo(heat, 6)
    expect((flow * (outletK(state) - state.inletK)) / riseK).toBeCloseTo(heat, 6)
    // Heat transfer from the fuel rises with flow to the power 0.8.
    const filmK = ((fuel.temperatureK - coolantReferenceK) * heat) / flow ** 0.8
    expect(state.fuelK - state.coolantK).toBeCloseTo(filmK, 5)
  })

  test.each([0.005, 1, 100])('never makes or loses heat in a step of %d s', (dtS) => {
    const state = createThermalState(fuel, loop)
    for (let i = 0; i < 50; i++) {
      const before = storedHeat(state)
      const heatW = (i % 3) * ratedPowerW
      stepThermal(state, model, heatW, 0.4, 0.7, 3, dtS)
      const gained = (heatW - heatRemovedW(state, model, 0.7, 3)) * dtS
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

test('natural circulation: flow cubed = power x buoyancy / pressure loss', () => {
  const flow = loop.flow as PumpedFlowParams
  const ratio = (75 * 9.80665 * 10) / 6e5
  expect(naturalFlow(model, 1) ** 3).toBeCloseTo(ratio, 12)
  expect(naturalFlow(model, 0.05) ** 3).toBeCloseTo(0.05 * ratio, 12)
  expect(naturalFlow(model, 0)).toBe(0)
  expect(flow.heightM).toBe(10)
})
