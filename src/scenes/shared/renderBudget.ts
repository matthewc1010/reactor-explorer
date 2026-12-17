/** The cost of one frame, every pass included, as `renderer.info` counts it. */
export interface FrameCost {
  readonly drawCalls: number
  readonly triangles: number
}

/**
 * The most that one whole frame of a reactor page may draw. Set by the visual review of step 1.8
 * part A (`reviews/1.8a-visual-reviewer.md`). The stage and the reactor core may use 60% of it.
 */
export const RENDER_BUDGET = {
  laptop: { drawCalls: 150, triangles: 600_000 },
  phone: { drawCalls: 120, triangles: 400_000 },
} as const satisfies Record<string, FrameCost>

/** Screens this wide or narrower count as phones. */
const PHONE_WIDTH_PX = 640

/** The budget for a screen of this width, in CSS pixels. */
export function budgetFor(screenWidth: number): FrameCost {
  return screenWidth <= PHONE_WIDTH_PX ? RENDER_BUDGET.phone : RENDER_BUDGET.laptop
}

export function isWithinBudget(cost: FrameCost, budget: FrameCost): boolean {
  return cost.drawCalls <= budget.drawCalls && cost.triangles <= budget.triangles
}
