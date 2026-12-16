import type {
  EngineInputId,
  EngineInputs,
  ReactivityBreakdown,
  ReactorPhysics,
} from '../data/types'

/** What sets the reactivity at one moment. */
export interface CoreConditions {
  readonly inputs: EngineInputs
  /** Where the control rods really are: 0 is fully in, 1 is fully out. */
  readonly rodWithdrawal: number
  /** Where the shutdown rods really are, in the same way. */
  readonly shutdownRodWithdrawal: number
  /** Average fuel temperature, K. Liquid fuel uses the coolant temperature instead. */
  readonly fuelTemperatureK: number
  /** Average coolant temperature in the core, or the pipe temperature for heat pipes, K. */
  readonly coolantTemperatureK: number
  /** K. The reference value if missing. */
  readonly moderatorTemperatureK?: number
  /** Average void in the core, 0 to 1. The reference value if missing. */
  readonly voidFraction?: number
}

/**
 * Worth of rods that are withdrawn by this much, compared with fully in.
 *
 * Rods have little effect near the ends of the core and the most in the middle, where the neutron
 * flux is highest: DOE-HDBK-1019/2-93, "Nuclear Physics and Reactor Theory", volume 2, pages 51 to 52.
 * The formula is approximate. It takes the flux as a sine from bottom to top, and the worth of each
 * piece of rod as the flux squared. The sum of sine squared gives the S-curve below.
 */
export function rodWorthPcm(withdrawal: number, worthPcm: number): number {
  const x = Math.min(1, Math.max(0, withdrawal))
  return worthPcm * (x - Math.sin(2 * Math.PI * x) / (2 * Math.PI))
}

/**
 * Where rods are after falling for `dtS` in a SCRAM. Use it for the control rods and the shutdown
 * rods. They fall at the same steady speed, the full length in `scramTimeS`, so rods that start
 * partly in arrive sooner.
 */
export function insertRods(withdrawal: number, scramTimeS: number, dtS: number): number {
  const next = withdrawal - dtS / scramTimeS
  // Many small steps leave a rounding error near 1e-14. Without this, a rod could stop just short.
  return next > 1e-9 ? next : 0
}

/** With no rod input, the control rods are fully out at the reference point. */
function referenceRodWithdrawal({ referenceInputs }: ReactorPhysics): number {
  return referenceInputs.rodWithdrawal ?? 1
}

function referenceCoolantK({ thermal: { cooling } }: ReactorPhysics): number {
  return cooling.kind === 'loop'
    ? (cooling.inletTemperatureK + cooling.outletTemperatureK) / 2
    : cooling.temperatureK
}

function referenceVoidFraction({ thermal: { cooling } }: ReactorPhysics): number | undefined {
  return cooling.kind === 'loop' ? cooling.boiling?.voidFraction : undefined
}

/**
 * The conditions where reactivity is exactly zero. Start the engine from these numbers. The same
 * values worked out in another way can differ by a rounding error, and then the total is not zero.
 */
export function referenceConditions(physics: ReactorPhysics): CoreConditions {
  const { fuel, moderator } = physics.thermal
  const coolantTemperatureK = referenceCoolantK(physics)
  const voidFraction = referenceVoidFraction(physics)
  return {
    inputs: physics.referenceInputs,
    rodWithdrawal: referenceRodWithdrawal(physics),
    shutdownRodWithdrawal: 1,
    fuelTemperatureK: fuel.kind === 'solid' ? fuel.temperatureK : coolantTemperatureK,
    coolantTemperatureK,
    ...(moderator && { moderatorTemperatureK: moderator.temperatureK }),
    ...(voidFraction !== undefined && { voidFraction }),
  }
}

/** Feedback on the change from the reference value. Zero if the reactor does not have this part. */
function feedbackPcm(
  coefficient: number | undefined,
  value: number | undefined,
  reference: number | undefined,
): number {
  if (coefficient === undefined || value === undefined || reference === undefined) return 0
  // Adding 0 turns -0 into 0, so that a readout never shows "-0".
  return coefficient * (value - reference) + 0
}

export type MutableReactivity = { -readonly [part in keyof ReactivityBreakdown]: number }

/**
 * Reactivity of each part, as the change from the reference point. Every part subtracts its own
 * reference value, so each one is exactly zero there.
 */
export function reactivityPcm(
  physics: ReactorPhysics,
  conditions: CoreConditions,
): ReactivityBreakdown {
  const result = { rods: 0, fuel: 0, coolant: 0, moderator: 0, void: 0, other: 0, total: 0 }
  updateReactivity(result, physics, conditions)
  return result
}

/** The same as `reactivityPcm`, but writes into `result`, so that an engine step creates no objects. */
export function updateReactivity(
  result: MutableReactivity,
  physics: ReactorPhysics,
  conditions: CoreConditions,
): void {
  const { rods: rodParams, feedback, thermal, referenceInputs } = physics
  const { worthPcm, shutdownWorthPcm } = rodParams

  const rods =
    rodWorthPcm(conditions.rodWithdrawal, worthPcm) -
    rodWorthPcm(referenceRodWithdrawal(physics), worthPcm) +
    (rodWorthPcm(conditions.shutdownRodWithdrawal, shutdownWorthPcm) - shutdownWorthPcm)

  const coolantReferenceK = referenceCoolantK(physics)
  const coolantK = conditions.coolantTemperatureK
  const fuel =
    thermal.fuel.kind === 'solid'
      ? feedbackPcm(feedback.fuelPcmPerK, conditions.fuelTemperatureK, thermal.fuel.temperatureK)
      : feedbackPcm(feedback.fuelPcmPerK, coolantK, coolantReferenceK)
  const coolant = feedbackPcm(feedback.coolantPcmPerK, coolantK, coolantReferenceK)
  const moderator = feedbackPcm(
    feedback.moderatorPcmPerK,
    conditions.moderatorTemperatureK,
    thermal.moderator?.temperatureK,
  )
  // The coefficient is for each 1% of void, and void is a fraction.
  const voidPart =
    100 *
    feedbackPcm(feedback.voidPcmPerPercent, conditions.voidFraction, referenceVoidFraction(physics))

  let other = 0
  for (const key in feedback.linearPcm) {
    const id = key as EngineInputId
    other += feedbackPcm(feedback.linearPcm[id], conditions.inputs[id], referenceInputs[id])
  }

  result.rods = rods
  result.fuel = fuel
  result.coolant = coolant
  result.moderator = moderator
  result.void = voidPart
  result.other = other
  result.total = rods + fuel + coolant + moderator + voidPart + other
}
