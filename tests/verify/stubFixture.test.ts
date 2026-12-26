/**
 * Guards the stub fixture used by the engine tests (see stubFixture.ts): the builder's frozen copy
 * must stay the Phase 1 stub, value for value, and the Phase 1 sliders must still hold its reference
 * point.
 */
import { describe, expect, test } from 'vitest'
import { toEngine } from '../../src/data/units'
import { PHASE1_STUB, stubControls, stubPwr } from './stubFixture'

describe('the frozen stub PWR', () => {
  test('is the Phase 1 stub at d9109eb, value for value', () => {
    expect(stubPwr).toEqual(PHASE1_STUB)
  })

  test('the Phase 1 slider defaults are its reference inputs', () => {
    for (const control of stubControls.controls) {
      if (control.kind !== 'slider') continue
      const reference = stubPwr.referenceInputs[control.input]
      expect(toEngine(control.default, control.unit), control.input).toBeCloseTo(
        reference ?? NaN,
        9,
      )
    }
  })
})
