import { useFrame } from '@react-three/fiber'
import { useMemo, useSyncExternalStore } from 'react'
import { Vector3 } from 'three'
import type { StageLabels } from './labelContext'
import styles from './Stage.module.css'
import type { TagView } from './tagView'

interface TagLayerProps {
  readonly labels: StageLabels
  readonly view: TagView
}

/**
 * A small name tag on every labelled part, for when the page shows labels. Screen readers skip the
 * tags, because the parts list already names every part.
 */
export function TagLayer({ labels, view }: TagLayerProps) {
  const { parts } = useSyncExternalStore(labels.subscribe, labels.getState)
  return (
    <div className={styles.tags} aria-hidden="true">
      {parts.map(({ id, name }) => (
        <span
          key={id}
          ref={(element) => {
            view.set(id, element)
            return () => view.set(id, null)
          }}
          className={styles.tag}
          data-visible="false"
        >
          <span>{name}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * Keeps each tag on its part as the camera moves. Tags hide while a part is focused, and the tag of
 * the part whose card is open hides so that the name is not shown twice.
 */
export function TagTracker({ labels, view }: TagLayerProps) {
  const point = useMemo(() => new Vector3(), [])
  useFrame(({ camera, size }) => {
    const { parts, focused } = labels.getState()
    const shown = labels.shown()
    for (let i = 0; i < parts.length; i++) {
      const { id } = parts[i]!
      const target = labels.target(id)
      if (!target || focused !== null || id === shown) {
        view.hide(id)
        continue
      }
      target.anchor(point).project(camera)
      const x = ((point.x + 1) / 2) * size.width
      const y = ((1 - point.y) / 2) * size.height
      if (point.z < 1 && x >= 0 && x <= size.width && y >= 0 && y <= size.height) {
        view.place(id, x, y)
      } else {
        view.hide(id)
      }
    }
  })
  return null
}
