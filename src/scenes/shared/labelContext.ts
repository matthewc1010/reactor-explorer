import { createContext, useContext } from 'react'
import { Box3, InstancedMesh, Mesh, Vector3, type Object3D } from 'three'
import type { Subject } from './framing'
import { boxSubject } from './labels'
import type { LabelStore } from './labelStore'
import type { Point3 } from './pipePath'

/** How the stage finds a labelled part in 3D. */
export interface LabelTarget {
  /** What the camera fits when it focuses on the part, in world space. */
  subject(): Subject
  /** Writes the point that the card points at, in world space, and returns `out`. */
  anchor(out: Vector3): Vector3
}

export type StageLabels = LabelStore<LabelTarget>

export const LabelContext = createContext<StageLabels | null>(null)

/** The labels of the `Stage` around this part. */
export function useLabels(): StageLabels {
  const labels = useContext(LabelContext)
  if (!labels) throw new Error('Labelled parts must be inside a Stage')
  return labels
}

const box = new Box3()
const piece = new Box3()
const low = new Vector3()
const high = new Vector3()

/**
 * The box around everything in `root` that can be seen and picked. Moving coolant is left out, because
 * its shape comes from a shader and its own box means nothing.
 */
export function pickableBox(root: Object3D, out: Box3): Box3 {
  out.makeEmpty()
  root.updateWorldMatrix(true, true)
  root.traverseVisible((object) => {
    // Parts that turn off picking give themselves their own `raycast`.
    if (!(object instanceof Mesh) || Object.hasOwn(object, 'raycast')) return
    if (object instanceof InstancedMesh) {
      if (object.count === 0) return
      object.computeBoundingBox()
      if (object.boundingBox) piece.copy(object.boundingBox)
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      if (object.geometry.boundingBox) piece.copy(object.geometry.boundingBox)
    }
    out.union(piece.applyMatrix4(object.matrixWorld))
  })
  return out
}

/**
 * Finds a part from its group. A focus subject and an anchor given in the group's own space win over
 * the ones worked out from its box.
 */
export function createLabelTarget(
  group: Object3D,
  focus: Subject | undefined,
  anchor: Point3 | undefined,
): LabelTarget {
  const boxAnchor = new Vector3()
  let measured = false
  const fromBox = (): Subject => {
    pickableBox(group, box)
    if (box.isEmpty()) {
      group.getWorldPosition(low)
      return { centre: [low.x, low.y, low.z], width: 1, height: 1 }
    }
    return boxSubject(box.min.toArray(), box.max.toArray())
  }
  return {
    subject() {
      if (!focus) return fromBox()
      group.updateWorldMatrix(true, false)
      group.localToWorld(high.set(...focus.centre))
      return { ...focus, centre: [high.x, high.y, high.z] }
    },
    anchor(out) {
      group.updateWorldMatrix(true, false)
      if (anchor) return group.localToWorld(out.set(...anchor))
      if (focus) return group.localToWorld(out.set(...focus.centre))
      // Worked out once and kept in the group's space, because the box is slow to measure.
      if (!measured) {
        group.worldToLocal(boxAnchor.set(...fromBox().centre))
        measured = true
      }
      return group.localToWorld(out.copy(boxAnchor))
    },
  }
}
