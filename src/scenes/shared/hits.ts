import { Vector3, type Intersection, type Material, type Object3D } from 'three'
import { cutDepth, type CutFaces } from './cut'

/** Some shaders throw away the part of a mesh that stands in the cut. Picking must do the same. */
interface HitCut {
  readonly faces: CutFaces
  /** The shader throws away points deeper into the cut than this, in metres. */
  readonly limit: number
}

const KEY = 'hitCut'

/**
 * Tells pointer picking that this material is not drawn deeper than `limit` into the cut, measured in
 * the mesh's own space with instances in their places (`vPlace` in the shader).
 */
export function markCutForHits<T extends Material>(material: T, faces: CutFaces, limit: number): T {
  const cut: HitCut = { faces, limit }
  material.userData[KEY] = cut
  return material
}

const local = new Vector3()

function materialOf(hit: Intersection): Material | undefined {
  const { material } = hit.object as Object3D & { material?: Material | Material[] }
  return Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material
}

/** True when the point that the pointer hit is drawn on screen. */
export function isSeen(hit: Intersection): boolean {
  for (let object: Object3D | null = hit.object; object; object = object.parent) {
    if (!object.visible) return false
  }
  const material = materialOf(hit)
  if (!material?.visible) return false
  const cut = material.userData[KEY] as HitCut | undefined
  if (!cut) return true
  hit.object.worldToLocal(local.copy(hit.point))
  return cutDepth(cut.faces, local.x, local.z) <= cut.limit
}

/** Leaves out hits on things that are hidden, so that the pointer finds what the visitor sees. */
export function keepSeenHits<T extends Intersection>(hits: T[]): T[] {
  return hits.filter(isSeen)
}
