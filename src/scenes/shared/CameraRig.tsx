import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { Spherical, type PerspectiveCamera } from 'three'
import { cameraFor, fitDistance, type Subject, type View } from './framing'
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
  /** Goes back to the view that the page asked for. */
  reset(): void
}

interface CameraRigProps {
  readonly subject: Subject
  readonly view: View
  readonly ref: Ref<CameraHandle>
}

/** Orbits the subject. Moves smoothly to a new view, or jumps with reduced motion. */
export function CameraRig({ subject, view, ref }: CameraRigProps) {
  const controls = useRef<CameraControls>(null)
  const placed = useRef(false)
  const { reducedMotion } = useStage()
  const aspect = useThree(({ size }) => size.width / Math.max(1, size.height))
  const fov = useThree(({ camera }) => (camera as PerspectiveCamera).fov)

  useEffect(() => {
    const rig = controls.current
    if (!rig) return
    if (!placed.current && !reducedMotion) {
      // Arrive with a short, slow push towards the subject.
      const start = { ...view, azimuth: view.azimuth + 0.35, zoom: (view.zoom ?? 1) * 0.8 }
      void rig.setLookAt(...cameraFor(subject, start, fov, aspect), false)
    }
    void rig.setLookAt(...cameraFor(subject, view, fov, aspect), !reducedMotion)
    placed.current = true
  }, [subject, view, fov, aspect, reducedMotion])

  useImperativeHandle(
    ref,
    () => ({
      zoomBy(factor) {
        const rig = controls.current
        // Start from the goal of the current move, so that quick presses add up.
        if (rig) void rig.dollyTo(goalDistance(rig) * factor, !reducedMotion)
      },
      reset() {
        const rig = controls.current
        if (rig) void rig.setLookAt(...cameraFor(subject, view, fov, aspect), !reducedMotion)
      },
    }),
    [subject, view, fov, aspect, reducedMotion],
  )

  const fitted = fitDistance(subject, fov, aspect)
  return (
    <CameraControls
      ref={controls}
      makeDefault
      mouseButtons={MOUSE}
      touches={TOUCHES}
      minDistance={Math.min(fitted, subject.width) * 0.75}
      maxDistance={fitted * 1.8}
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
