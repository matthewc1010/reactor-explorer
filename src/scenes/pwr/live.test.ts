import { describe, expect, it } from 'vitest'
import { physics } from '../../data/reactors/pwr/physics'
import type { EngineSnapshot } from '../../data/types'
import { createSimulationStore } from '../../store/simulation'
import { createLiveValues, FUEL_HEAT_AT_RATED, heatBands, heatPosition } from './live'

function snapshotWith(change: Partial<EngineSnapshot>): EngineSnapshot {
  return {
    timeS: 0,
    readouts: {},
    reactivityPcm: { rods: 0, fuel: 0, coolant: 0, moderator: 0, void: 0, other: 0, total: 0 },
    fissionFraction: 1,
    rodWithdrawal: 0.7,
    shutdownRodWithdrawal: 1,
    turbineFlowFraction: 1,
    scram: null,
    inputs: {},
    activeActions: [],
    ...change,
  }
}

describe('heat scale', () => {
  it('maps a band onto 0 to 1 and clamps outside it', () => {
    const band = { coldK: 500, hotK: 600 }
    expect(heatPosition(550, band)).toBeCloseTo(0.5)
    expect(heatPosition(400, band)).toBe(0)
    expect(heatPosition(700, band)).toBe(1)
    expect(heatPosition(NaN, band)).toBe(0)
  })

  it('makes water white hot where it would boil, and fuel hot but not white at full power', () => {
    const bands = heatBands(physics)
    const { cooling, fuel } = physics.thermal
    if (cooling.kind !== 'loop' || fuel.kind !== 'solid') throw new Error('PWR shape changed')
    expect(heatPosition(cooling.saturationTemperatureK ?? NaN, bands.coolant)).toBe(1)
    expect(heatPosition(cooling.outletTemperatureK, bands.coolant)).toBeGreaterThan(
      heatPosition(cooling.inletTemperatureK, bands.coolant),
    )
    expect(heatPosition(fuel.temperatureK, bands.fuel)).toBeCloseTo(FUEL_HEAT_AT_RATED)
  })
})

describe('live values', () => {
  it('gives full power running before the first snapshot', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', {})
    const live = createLiveValues('pwr', physics, store.getState)
    expect(live.power()).toBe(1)
    expect(live.controlRods()).toBe(physics.referenceInputs.rodWithdrawal)
    expect(live.shutdownRods()).toBe(1)
    expect(live.fuelHeat()).toBeCloseTo(FUEL_HEAT_AT_RATED)
  })

  it('follows where the rods really are, not where the slider is', () => {
    const store = createSimulationStore()
    const { load, publish, setTarget } = store.getState()
    load('pwr', { rodWithdrawal: 0.7 })
    setTarget('rodWithdrawal', 0.9)
    publish(snapshotWith({ rodWithdrawal: 0.25, shutdownRodWithdrawal: 0.1 }))
    const live = createLiveValues('pwr', physics, store.getState)
    expect(live.controlRods()).toBe(0.25)
    expect(live.shutdownRods()).toBe(0.1)
  })

  it('takes the glow from thermal power, which includes decay heat after a SCRAM', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', {})
    store
      .getState()
      .publish(snapshotWith({ fissionFraction: 0.001, readouts: { thermalPowerFraction: 0.06 } }))
    expect(createLiveValues('pwr', physics, store.getState).power()).toBe(0.06)
  })

  it('colours cooler fuel and water lower on the heat scale', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', {})
    const live = createLiveValues('pwr', physics, store.getState)
    const hot = { fuel: live.fuelHeat(), water: live.waterHeat(), outlet: live.outletHeat() }
    store.getState().publish(
      snapshotWith({
        readouts: {
          fuelTemperature: 570,
          coolantOutletTemperature: 566,
          coolantInletTemperature: 564,
        },
      }),
    )
    expect(live.fuelHeat()).toBeLessThan(hot.fuel)
    expect(live.waterHeat()).toBeLessThan(hot.water)
    expect(live.outletHeat()).toBeLessThan(hot.outlet)
  })

  it('ignores a snapshot left by another reactor', () => {
    const store = createSimulationStore()
    store.getState().load('bwr', {})
    store.getState().publish(snapshotWith({ rodWithdrawal: 0 }))
    const live = createLiveValues('pwr', physics, store.getState)
    expect(live.controlRods()).toBe(physics.referenceInputs.rodWithdrawal)
  })
})
