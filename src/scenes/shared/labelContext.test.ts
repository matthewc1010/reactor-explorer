import {
  Box3,
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three'
import { describe, expect, it } from 'vitest'
import { createLabelTarget, pickableBox } from './labelContext'

const material = new MeshBasicMaterial()

describe('pickableBox', () => {
  it('covers every visible mesh, with instances in their places', () => {
    const group = new Group()
    const box = new Mesh(new BoxGeometry(2, 2, 2), material)
    const copies = new InstancedMesh(new BoxGeometry(1, 1, 1), material, 2)
    copies.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, 0))
    copies.setMatrixAt(1, new Matrix4().makeTranslation(-5, 0, 0))
    group.add(box, copies)
    const found = pickableBox(group, new Box3())
    expect(found.min.toArray()).toEqual([-5.5, -1, -1])
    expect(found.max.toArray()).toEqual([5.5, 1, 1])
  })

  it('leaves out hidden meshes and meshes that turn off picking', () => {
    const group = new Group()
    group.add(new Mesh(new BoxGeometry(2, 2, 2), material))
    const hidden = new Mesh(new BoxGeometry(20, 20, 20), material)
    hidden.visible = false
    const flow = new Mesh(new BoxGeometry(40, 40, 40), material)
    flow.raycast = () => undefined
    group.add(hidden, flow)
    expect(pickableBox(group, new Box3()).max.toArray()).toEqual([1, 1, 1])
  })
})

describe('createLabelTarget', () => {
  it('works out the subject and anchor from the box, in world space', () => {
    const outer = new Group()
    outer.position.set(10, 0, 0)
    const group = new Group()
    group.add(new Mesh(new BoxGeometry(2, 4, 2), material))
    outer.add(group)
    const target = createLabelTarget(group, undefined, undefined)
    expect(target.subject()).toEqual({ centre: [10, 0, 0], width: 2, height: 4 })
    expect(target.anchor(new Vector3()).toArray()).toEqual([10, 0, 0])
  })

  it('moves a given focus and anchor from the group into world space', () => {
    const group = new Group()
    group.position.set(0, 3, 0)
    const target = createLabelTarget(group, { centre: [1, 1, 1], width: 2, height: 2 }, [0, 2, 0])
    expect(target.subject()).toEqual({ centre: [1, 4, 1], width: 2, height: 2 })
    expect(target.anchor(new Vector3()).toArray()).toEqual([0, 5, 0])
  })

  it('points at the middle of the focus when no anchor is given', () => {
    const group = new Group()
    const target = createLabelTarget(group, { centre: [1, 2, 3], width: 1, height: 1 }, undefined)
    expect(target.anchor(new Vector3()).toArray()).toEqual([1, 2, 3])
  })
})
