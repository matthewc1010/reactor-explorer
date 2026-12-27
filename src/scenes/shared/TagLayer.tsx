import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { Vector3 } from 'three'
import type { StageLabels } from './labelContext'
import styles from './Stage.module.css'
import { trackTags, type StagePoint, type TagView } from './tagView'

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
        <Tag key={id} id={id} name={name} view={view} />
      ))}
    </div>
  )
}

interface TagProps {
  readonly id: string
  readonly name: string
  readonly view: TagView
}

/**
 * One tag. Its ref stays the same while the layer draws again, so the view keeps track of what the
 * element shows.
 */
function Tag({ id, name, view }: TagProps) {
  const ref = useCallback(
    (element: HTMLSpanElement | null) => {
      view.set(id, element)
      return () => view.set(id, null)
    },
    [id, view],
  )
  return (
    <span ref={ref} className={styles.tag} data-visible="false">
      <span>{name}</span>
    </span>
  )
}

/**
 * Keeps each tag on its part as the camera moves. Tags hide while a part is focused, and the tag of
 * the part whose card is open hides so that the name is not shown twice.
 */
export function TagTracker({ labels, view }: TagLayerProps) {
  const anchor = useMemo(() => new Vector3(), [])
  const point = useMemo((): StagePoint => ({ x: 0, y: 0 }), [])
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const locate = useCallback(
    (id: string, out: StagePoint) => {
      const target = labels.target(id)
      if (!target) return false
      target.anchor(anchor).project(camera)
      out.x = ((anchor.x + 1) / 2) * size.width
      out.y = ((1 - anchor.y) / 2) * size.height
      return anchor.z < 1 && out.x >= 0 && out.x <= size.width && out.y >= 0 && out.y <= size.height
    },
    [labels, anchor, camera, size],
  )
  useFrame(() => trackTags(labels, view, locate, point, size.width))
  return null
}
