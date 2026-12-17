import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useRef, useSyncExternalStore, type Ref } from 'react'
import { Spherical, type PerspectiveCamera } from 'three'
import { cameraFor, fitDistance, type Subject, type View } from './framing'
import type { StageLabels } from './labelContext'
import { focusView } from './labels'
import { useStage } from './palette'

const GOAL = new Spherical()

const { ACTION } = CameraControlsImpl

// The stage handles the wheel itself, so that it can leave scrolling to the page.
const MOUSE = {
  left: ACTION.ROTATE,
  middle: ACTION.DOLLY,
  right: ACTION.TRUCK,
  wheel: ACTION.NONE,
} as const
// One finger moving up or down scrolls the page, so two fingers can also tilt the model.
const TOUCHES = {
  one: ACTION.TOUCH_ROTATE,
  two: ACTION.TOUCH_DOLLY_ROTATE,
  three: ACTION.TOUCH_TRUCK,
} as const

export interface CameraHandle {
  /** Multiplies the distance to the model. Below 1 moves closer. */
  zoomBy(factor: number): void
  /** Goes back to the view that the page asked for, and lets go of any focused part. */
  reset(): void
}

interface CameraRigProps {
  readonly subject: Subject
  readonly view: View
  readonly labels: StageLabels
  readonly ref: Ref<CameraHandle>
}

/**
 * Orbits the subject, or a part of it that has been focused. Moves smoothly to a new view, or jumps
 * with reduced motion.
 */
export function CameraRig({ subject, view, labels, ref }: CameraRigProps) {
  // Only the focused part matters here, so hovering does not draw the stage again.
  const focused = useSyncExternalStore(labels.subscribe, () => labels.getState().focused)
  const controls = useRef<CameraControls>(null)
  const placed = useRef(false)
  const { reducedMotion } = useStage()
  const aspect = useThree(({ size }) => size.width / Math.max(1, size.height))
  const fov = useThree(({ camera }) => (camera as PerspectiveCamera).fov)

  useEffect(() => {
    const rig = controls.current
    if (!rig) return
    const fitted = fitDistance(subject, fov, aspect)
    rig.maxDistance = fitted * 1.8
    const part = focused === null ? undefined : labels.target(focused)?.subject()
    if (part) {
      // Look from where the camera is now, so that it steps closer instead of swinging round.
      const { theta, phi } = rig.getSpherical(GOAL, true)
      rig.minDistance = Math.min(fitDistance(part, fov, aspect), part.width) * 0.75
      void rig.setLookAt(
        ...cameraFor(part, focusView(theta, Math.PI / 2 - phi), fov, aspect),
        !reducedMotion,
      )
      placed.current = true
      return
    }
    rig.minDistance = Math.min(fitted, subject.width) * 0.75
    if (!placed.current && !reducedMotion) {
      // Arrive with a short, slow push towards the subject.
      const start = { ...view, azimuth: view.azimuth + 0.35, zoom: (view.zoom ?? 1) * 0.8 }
      void rig.setLookAt(...cameraFor(subject, start, fov, aspect), false)
    }
    void rig.setLookAt(...cameraFor(subject, view, fov, aspect), !reducedMotion)
    placed.current = true
  }, [subject, view, focused, labels, fov, aspect, reducedMotion])

  useImperativeHandle(
    ref,
    () => ({
      zoomBy(factor) {
        const rig = controls.current
        // Start from the goal of the current move, so that quick presses add up.
        if (rig) void rig.dollyTo(goalDistance(rig) * factor, !reducedMotion)
      },
      reset() {
        labels.focus(null)
        const rig = controls.current
        if (rig) void rig.setLookAt(...cameraFor(subject, view, fov, aspect), !reducedMotion)
      },
    }),
    [subject, view, labels, fov, aspect, reducedMotion],
  )

  // The distance limits are set with each move, because a focused part needs its own.
  return (
    <CameraControls
      ref={controls}
      makeDefault
      mouseButtons={MOUSE}
      touches={TOUCHES}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI * 0.56}
      smoothTime={0.45}
      draggingSmoothTime={reducedMotion ? 0 : 0.12}
    />
  )
}

/** Distance that the camera is moving to. `distance` alone is where it is now. */
function goalDistance(rig: CameraControls): number {
  return rig.getSpherical(GOAL, true).radius
}
