import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type Intersection,
  type Object3D,
} from 'three'
import { describe, expect, it } from 'vitest'
import { cutFaces } from './cut'
import { isSeen, keepSeenHits, markCutForHits } from './hits'

function hitOn(object: Object3D, point: Vector3): Intersection {
  return { object, point, distance: 1, face: null }
}

/** A quarter cut facing +x and +z. */
const quarter = cutFaces({ centre: Math.PI / 4, sweep: Math.PI / 2 })

describe('pointer hits', () => {
  it('keeps a hit on a plain visible mesh', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    expect(isSeen(hitOn(mesh, new Vector3()))).toBe(true)
  })

  it('drops hits on hidden meshes, inside hidden groups, or with hidden materials', () => {
    const group = new Group()
    const inGroup = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    group.add(inGroup)
    group.visible = false
    const noMaterial = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ visible: false }))
    expect(isSeen(hitOn(inGroup, new Vector3()))).toBe(false)
    expect(isSeen(hitOn(noMaterial, new Vector3()))).toBe(false)
  })

  it('drops hits on the part of a mesh that its shader throws away in the cut', () => {
    const material = markCutForHits(new MeshBasicMaterial(), quarter, 0.001)
    const mesh = new Mesh(new BoxGeometry(), material)
    expect(isSeen(hitOn(mesh, new Vector3(1, 0, 1)))).toBe(false)
    expect(isSeen(hitOn(mesh, new Vector3(-1, 0, -1)))).toBe(true)
  })

  it('measures the cut in the space of the mesh, not the world', () => {
    const material = markCutForHits(new MeshBasicMaterial(), quarter, 0.001)
    const mesh = new Mesh(new BoxGeometry(), material)
    mesh.position.set(10, 0, 10)
    mesh.updateMatrixWorld()
    expect(isSeen(hitOn(mesh, new Vector3(9, 0, 9)))).toBe(true)
    expect(isSeen(hitOn(mesh, new Vector3(11, 0, 11)))).toBe(false)
  })

  it('filters a list of hits and keeps their order', () => {
    const seen = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    const hidden = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
    hidden.visible = false
    const hits = [hitOn(hidden, new Vector3()), hitOn(seen, new Vector3())]
    expect(keepSeenHits(hits).map(({ object }) => object)).toEqual([seen])
  })
})
