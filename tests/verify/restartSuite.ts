/**
 * The restart check from step 2.0, criterion 3, as a set of tests that both `neutronSource.test.ts`
 * (engine, with stronger rods) and `pwr.test.ts` (the real PWR data, step 2.1) register.
 *
 * A SCRAM keeps every rod in until a reset, so the shutdown is the deepest one the sliders allow
 * without a SCRAM (`deepestSliderInputs`). The tests share one engine and run in order: two half hours
 * shut down, then the restart from where they left off. That keeps each test short.
 *
 * Expected: fission power reaches 1% within 600 s of the start of the withdrawal, and the rise follows
 * the stable period from the inhour equation for the reactivity actually held, within 10% (working in
 * `theory.ts`).
 */
import { expect, test } from 'vitest'
import type { ReactorControls, ReactorPhysics } from '../../src/data/types'
import { createEngine } from '../../src/physics/engine'
import { deepestSliderInputs, nonFinite, restartWithRods, run, stablePeriodS } from './theory'

const HOUR = 3600

export function restartTests(
  physics: ReactorPhysics,
  controls: ReactorControls,
  enabled: boolean,
  note: string,
): void {
  const restart = { engine: createEngine(physics), inputs: deepestSliderInputs(physics, controls) }

  test.skipIf(!enabled)(
    `first 30 minutes at the deepest slider shutdown, with no trip${note}`,
    () => {
      const half = run(restart.engine, HOUR / 2, restart.inputs)
      expect(nonFinite(half)).toEqual([])
      expect(half.scram).toBeNull()
    },
  )

  test.skipIf(!enabled)(
    `the next 30 minutes: still shut down and finite, with no trip${note}`,
    () => {
      const shut = run(restart.engine, HOUR / 2, restart.inputs)
      expect(shut.timeS).toBeCloseTo(HOUR, 3)
      expect(nonFinite(shut)).toEqual([])
      expect(shut.scram).toBeNull()
      expect(shut.reactivityPcm.total).toBeLessThan(-500)
      expect(shut.fissionFraction).toBeLessThan(1e-4)
      expect(shut.fissionFraction).toBeGreaterThan(0)
    },
  )

  test.skipIf(!enabled)(
    `then rods to +300 pcm: 1% within 600 s, and the rise follows the inhour period within 10%${note}`,
    () => {
      expect(restart.engine.snapshot().timeS, 'the shutdown tests must run first').toBeCloseTo(
        HOUR,
        3,
      )
      const result = restartWithRods(restart.engine, restart.inputs, 300)
      expect(result.bad).toEqual([])
      expect(result.scrammed).toBe(false)
      expect(result.reachedTarget, `rods stopped at ${result.finalRodWithdrawal}`).toBe(true)
      expect(result.timeTo1PercentS).not.toBeNull()
      expect(result.timeTo1PercentS ?? Infinity).toBeLessThanOrEqual(600)
      expect(result.windowEfolds).toBeGreaterThanOrEqual(1)
      expect(result.worstRhoErrorPcm ?? Infinity).toBeLessThanOrEqual(5)
      const predicted = stablePeriodS(physics.kinetics, result.meanRhoPcm ?? NaN)
      const measured = result.measuredPeriodS ?? NaN
      expect(
        Math.abs(measured / predicted - 1),
        `measured ${measured} s, inhour ${predicted} s`,
      ).toBeLessThan(0.1)
    },
  )
}
