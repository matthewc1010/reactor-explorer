/** What the camera should fit on screen, in metres. */
export interface Subject {
  readonly centre: readonly [x: number, y: number, z: number]
  /** Across, seen from the side. */
  readonly width: number
  readonly height: number
}

/** Where the camera stands. Angles are in radians and match `Cut`: 0 looks from +z. */
export interface View {
  readonly azimuth: number
  /** Up from the horizon. */
  readonly elevation: number
  /** 1 fits the subject. 2 is twice as close. */
  readonly zoom?: number
  /** Moves the point that the camera looks at, in metres. */
  readonly offset?: readonly [x: number, y: number, z: number]
}

/** Distance that fits the subject on a screen of any shape, with a margin around it. */
export function fitDistance(
  subject: Subject,
  fovDegrees: number,
  aspect: number,
  margin = 1.08,
): number {
  const tangent = Math.tan((fovDegrees * Math.PI) / 360)
  const forHeight = subject.height / 2 / tangent
  const forWidth = subject.width / 2 / (tangent * aspect)
  return Math.max(forHeight, forWidth) * margin + subject.width * 0.3
}

/** Camera position and target for a view, as x, y, z, x, y, z. */
export function cameraFor(
  subject: Subject,
  view: View,
  fovDegrees: number,
  aspect: number,
): [number, number, number, number, number, number] {
  const distance = fitDistance(subject, fovDegrees, aspect) / (view.zoom ?? 1)
  const [ox, oy, oz] = view.offset ?? [0, 0, 0]
  const x = subject.centre[0] + ox
  const y = subject.centre[1] + oy
  const z = subject.centre[2] + oz
  const level = Math.cos(view.elevation) * distance
  return [
    x + Math.sin(view.azimuth) * level,
    y + Math.sin(view.elevation) * distance,
    z + Math.cos(view.azimuth) * level,
    x,
    y,
    z,
  ]
}
