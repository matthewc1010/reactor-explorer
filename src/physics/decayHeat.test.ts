import { describe, expect, test } from 'vitest'
import { createDecayHeat, createDecayHeatModel, decayHeatShare, stepDecayHeat } from './decayHeat'

const DAY_S = 86_400
const YEAR_S = 3.15e7

/** Way-Wigner as a fraction of the power before shutdown. */
function wayWigner(timeS: number, operatingTimeS: number): number {
  return 0.0622 * (timeS ** -0.2 - (timeS + operatingTimeS) ** -0.2)
}

describe('decay heat', () => {
  test('is about 6% of power after a year at full power', () => {
    expect(decayHeatShare(YEAR_S)).toBeCloseTo(wayWigner(1, YEAR_S), 12)
    expect(decayHeatShare(YEAR_S)).toBeCloseTo(0.0602, 4)
    const state = createDecayHeat(createDecayHeatModel(YEAR_S))
    expect(state.total).toBeCloseTo(decayHeatShare(YEAR_S), 15)
  })

  test('stays the same at steady power', () => {
    const model = createDecayHeatModel(YEAR_S)
    const state = createDecayHeat(model)
    const start = structuredClone(state)
    for (let i = 0; i < 1000; i++) stepDecayHeat(state, model, 1, 10)
    expect(state).toEqual(start)
  })

  test.each([DAY_S, 30 * DAY_S, YEAR_S, 16 * YEAR_S])(
    'follows Way-Wigner within 5%% from 1 s to 24 hours after %d s at power',
    (operatingTimeS) => {
      const model = createDecayHeatModel(operatingTimeS)
      const state = createDecayHeat(model)
      let timeS = 0
      let previous = state.total
      for (let next = 1; next <= DAY_S; next *= 1.05) {
        stepDecayHeat(state, model, 0, next - timeS)
        timeS = next
        const error = state.total / wayWigner(timeS, operatingTimeS) - 1
        expect(Math.abs(error), `${timeS} s`).toBeLessThan(0.05)
        expect(state.total).toBeLessThan(previous)
        previous = state.total
      }
    },
  )

  test.each([DAY_S, YEAR_S, 16 * YEAR_S])(
    'a short burst of fission only ever adds heat, %d s at power',
    (operatingTimeS) => {
      // The model is linear, so if one burst never gives negative heat, no power history can.
      const model = createDecayHeatModel(operatingTimeS)
      const state = { groups: model.shares.map(() => 0), total: 0 }
      stepDecayHeat(state, model, 1, 0.001)
      for (let i = 0; i < 2000; i++) {
        expect(state.total).toBeGreaterThan(0)
        stepDecayHeat(state, model, 0, i < 1000 ? 0.01 : 60)
      }
    },
  )

  test('does not depend on the timestep', () => {
    const model = createDecayHeatModel(YEAR_S)
    const coarse = createDecayHeat(model)
    const fine = createDecayHeat(model)
    stepDecayHeat(coarse, model, 0.3, 100)
    for (let i = 0; i < 1000; i++) stepDecayHeat(fine, model, 0.3, 0.1)
    expect(fine.total / coarse.total).toBeCloseTo(1, 10)
  })
})
