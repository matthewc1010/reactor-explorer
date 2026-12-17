/** The parts of a wheel event that matter here. */
interface Wheel {
  readonly deltaY: number
  /** 0: pixels, 1: lines, 2: pages. */
  readonly deltaMode: number
  readonly ctrlKey: boolean
  readonly metaKey: boolean
}

/**
 * The wheel belongs to the page. It zooms only when the visitor asks for it, with a key or by clicking
 * the model first. A pinch on a trackpad arrives as a wheel event with Ctrl, so it zooms too.
 */
export function wheelZooms({ ctrlKey, metaKey }: Wheel, clickedIn: boolean): boolean {
  return ctrlKey || metaKey || clickedIn
}

/** How much to multiply the camera distance by. Limited, so one notch never makes a big jump. */
export function wheelFactor({ deltaY, deltaMode, ctrlKey }: Wheel): number {
  const pixels = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1)
  // Trackpad pinches send small steps, and mouse wheels send about 100 per notch.
  const speed = ctrlKey && Math.abs(pixels) < 40 ? 0.01 : 0.0014
  return Math.exp(Math.min(0.25, Math.max(-0.25, pixels * speed)))
}
