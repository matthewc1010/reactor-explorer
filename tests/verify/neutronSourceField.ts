/**
 * The one place that says where the neutron source (step 2.0) lives in the reactor physics data, and
 * which of the 2.0 and 2.1 checks can run yet. Used by `neutronSource.test.ts` and `pwr.test.ts`.
 *
 * The orchestrator published the field on 2026-12-20 (main at cf1a816): `kinetics.neutronSourcePerS`,
 * a fraction of the full-power neutron population per second, which is the same unit as S here.
 *
 * What each setting means:
 * - `path`: the keys from `ReactorPhysics` down to the field, for example `['neutronSourcePerS']` or
 *   `['kinetics', 'sourcePerS']`.
 * - `valuePerUnitS`: how to turn S into the field's unit. In these tests, S is the source in point
 *   kinetics form: the rate it adds to the neutron population, as a fraction of the population at the
 *   reference point (full power) per second, so dn/dt = (rho - beta) n / Lambda + sum(lambda c) + S.
 *   The field value is S x `valuePerUnitS`. If the field uses the same unit, this is 1.
 * - `published`: true once the field is in `src/data/types.ts`.
 *
 * `engineHasSource` is true once the engine has the source term (the 2.0 commit under check).
 * `pwrDataDone` is true once the 2.1 PWR data is in (the 2.1 commit under check).
 */
export const SOURCE_FIELD = {
  published: true,
  path: ['kinetics', 'neutronSourcePerS'] as readonly string[],
  valuePerUnitS: 1,
} as const

export const STEPS = {
  engineHasSource: false,
  pwrDataDone: false,
} as const
