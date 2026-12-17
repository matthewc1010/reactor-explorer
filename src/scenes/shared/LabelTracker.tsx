import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Vector3 } from 'three'
import type { StageLabels } from './labelContext'
import type { LabelView } from './labelView'

interface LabelTrackerProps {
  readonly labels: StageLabels
  readonly view: LabelView
}

/** Keeps the label card next to its part as the camera moves. Writes straight to the page. */
export function LabelTracker({ labels, view }: LabelTrackerProps) {
  const point = useMemo(() => new Vector3(), [])

  // Runs after the camera controls, which move the camera at priority -1. A priority above 0 would
  // stop the automatic drawing of the scene.
  useFrame(({ camera, size }) => {
    const id = labels.shown()
    const target = id === null ? undefined : labels.target(id)
    if (!target) {
      view.hide()
      return
    }
    target.anchor(point).project(camera)
    const x = ((point.x + 1) / 2) * size.width
    const y = ((1 - point.y) / 2) * size.height
    if (point.z < 1 && x >= 0 && x <= size.width && y >= 0 && y <= size.height) {
      view.place(x, y, size)
    } else {
      view.hide()
    }
  })
  return null
}
