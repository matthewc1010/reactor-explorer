import { describe, expect, it } from 'vitest'
import { budgetFor, isWithinBudget, RENDER_BUDGET } from './renderBudget'

describe('render budget', () => {
  it('uses the phone budget on narrow screens', () => {
    expect(budgetFor(390)).toBe(RENDER_BUDGET.phone)
    expect(budgetFor(1440)).toBe(RENDER_BUDGET.laptop)
  })

  it('gives a phone less than a laptop', () => {
    expect(RENDER_BUDGET.phone.drawCalls).toBeLessThan(RENDER_BUDGET.laptop.drawCalls)
    expect(RENDER_BUDGET.phone.triangles).toBeLessThan(RENDER_BUDGET.laptop.triangles)
  })

  it('needs both counts to be inside the budget', () => {
    const budget = RENDER_BUDGET.laptop
    expect(isWithinBudget({ drawCalls: 150, triangles: 600_000 }, budget)).toBe(true)
    expect(isWithinBudget({ drawCalls: 151, triangles: 1 }, budget)).toBe(false)
    expect(isWithinBudget({ drawCalls: 1, triangles: 600_001 }, budget)).toBe(false)
  })
})
