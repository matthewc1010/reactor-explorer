import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import type { Subject } from './framing'
import { createLabelTarget, useLabels } from './labelContext'
import { isClick, type PartLabel } from './labels'
import type { Point3 } from './pipePath'

interface LabelledProps {
  /** Keep the object the same between renders. */
  readonly label: PartLabel
  /** What the camera fits when it focuses on the part, in this group's space. The box by default. */
  readonly focus?: Subject
  /** The point that the card points at, in this group's space. The middle of `focus` by default. */
  readonly anchor?: Point3
  readonly children: ReactNode
}

/**
 * Names a part of the model. Hovering it shows its label, and a click or tap focuses the camera on it.
 * The stage also lists it, so that keyboard and screen reader users can reach it.
 */
export function Labelled({ label, focus, anchor, children }: LabelledProps) {
  const labels = useLabels()
  const group = useRef<Group>(null)

  useEffect(() => {
    if (!group.current) return
    labels.add(label, createLabelTarget(group.current, focus, anchor))
    return () => labels.remove(label.id)
  }, [labels, label, focus, anchor])

  // The nearest part wins over any part behind it. A pressed button means the model is being turned,
  // so the card hides until the pointer is free again. Touch always presses, so it never hovers.
  const onMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (event.nativeEvent.buttons !== 0) labels.leave(label.id)
    else if (labels.getState().hovered !== label.id) labels.hover(label.id)
  }
  const onOut = () => labels.leave(label.id)
  const onClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (isClick(event.delta)) labels.focus(label.id)
  }

  return (
    <group
      ref={group}
      onPointerOver={onMove}
      onPointerMove={onMove}
      onPointerOut={onOut}
      onClick={onClick}
    >
      {children}
    </group>
  )
}
