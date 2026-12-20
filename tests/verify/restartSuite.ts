/**
 * The restart check from step 2.0, criterion 3, as a set of tests that both `neutronSource.test.ts`
 * (engine, with stronger rods) and `pwr.test.ts` (the real PWR data, step 2.1) register.
 *
 * A SCRAM keeps every rod in until a reset, so the shutdown is the deepest one the sliders allow
 * without a SCRAM (`deepestSliderInputs`). Then, as the criteria say (changed on 2026-12-20, main at
 * cf1a816), boron goes back to its default before the rods move, as a real restart dilutes boron.
 * The reactor must stay below critical with the rods in while the boron comes back, or the restart
 * would not be a rod restart. Every other slider stays where the shutdown put it.
 *
 * The tests share one engine and run in order: two half hours shut down, the boron dilution, then the
 * restart from where they left off. That keeps each test short.
 *
 * Expected: fission power reaches 1% within 600 s of the start of the rod withdrawal, and the rise follows
 * the stable period from the inhour equation for the reactivity actually held, within 10% (working in
 * `theory.ts`).
 */
import { expect, test } from 'vitest'
import type { EngineInputs, ReactorControls, ReactorPhysics } from '../../src/data/types'
import { createEngine } from '../../src/physics/engine'
import { deepestSliderInputs, nonFinite, restartWithRods, run, stablePeriodS } from './theory'

const HOUR = 3600

export function restartTests(
  physics: ReactorPhysics,
  controls: ReactorControls,
  enabled: boolean,
  note: string,
): void {
  const restart = {
    engine: createEngine(physics),
    inputs: deepestSliderInputs(physics, controls),
    diluted: false,
  }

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
      // This shutdown is less deep than the 2.0 floor case (no SCRAM), so by P = -S Lambda / rho its
      // level must be at least that floor's lower bound. Without a source it would fall far below.
      expect(shut.fissionFraction).toBeGreaterThanOrEqual(1e-10)
    },
  )

  const restartInputs = (): EngineInputs => {
    const boron = physics.referenceInputs.boronPpm
    return boron === undefined ? restart.inputs : { ...restart.inputs, boronPpm: boron }
  }

  test.skipIf(!enabled)(
    `then boron back to its default with the rods in: still below critical, no trip${note}`,
    () => {
      expect(restart.engine.snapshot().timeS, 'the shutdown tests must run first').toBeCloseTo(
        HOUR,
        3,
      )
      const inputs = restartInputs()
      const target = inputs.boronPpm
      let highest = -Infinity
      let done = false
      // Up to 30 minutes for the boron to reach its default at the data's mixing speed.
      for (let i = 0; i < 1800 && !done; i++) {
        const s = run(restart.engine, 1, inputs)
        expect(nonFinite(s)).toEqual([])
        expect(s.scram).toBeNull()
        highest = Math.max(highest, s.reactivityPcm.total)
        done = target === undefined || Math.abs((s.inputs.boronPpm ?? NaN) - target) < 1e-6
      }
      restart.diluted = done
      expect(done, 'boron did not reach its default within 30 minutes').toBe(true)
      expect(highest, 'the reactor went critical with the rods in').toBeLessThan(0)
    },
  )

  test.skipIf(!enabled)(
    `then rods to +300 pcm: 1% within 600 s, and the rise follows the inhour period within 10%${note}`,
    () => {
      expect(restart.diluted, 'the dilution test must run first').toBe(true)
      const result = restartWithRods(restart.engine, restartInputs(), 300)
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
