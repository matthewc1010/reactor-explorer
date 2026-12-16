/** Who a one finger drag belongs to. */
export type DragOwner = 'undecided' | 'page' | 'model'

/** Pixels that a finger moves before its direction is clear. */
const SLACK = 6

/** Up or down scrolls the page, and sideways turns the model. `dx` and `dy` are from the first touch. */
export function dragOwner(dx: number, dy: number): DragOwner {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SLACK) return 'undecided'
  return Math.abs(dx) > Math.abs(dy) ? 'model' : 'page'
}
