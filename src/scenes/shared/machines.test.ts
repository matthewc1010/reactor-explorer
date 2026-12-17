import { Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { cutDepth, cutFaces, type Cut } from './cut'
import { plateGeometry } from './plate'
import { pumpBody, pumpFlowPath, pumpPorts, pumpRotor, type PumpSpec } from './pumpSpec'
import {
  bladeGeometry,
  bladePlaces,
  TURBINE_CUT,
  turbineCasing,
  turbineFlow,
  turbineRotor,
  type TurbineSpec,
} from './turbineSpec'

const pump: PumpSpec = {
  pipeRadius: 0.36,
  casingRadius: 0.8,
  outletLength: 0.45,
  outletAngle: 2,
  motorRadius: 0.6,
  motorHeight: 1.7,
}
const turbine: TurbineSpec = {
  length: 5,
  inletRadius: 0.7,
  outletRadius: 1.5,
  stages: 6,
  blades: 24,
  inletPipe: 0.3,
  outletPipe: 0.6,
}
const cut: Cut = { centre: 0, sweep: 2 }

function problems(geometry: BufferGeometry): { broken: number; wrongWay: number } {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const index = geometry.getIndex()!
  const broken = [...position.array, ...normal.array].filter((n) => !Number.isFinite(n)).length
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  let wrongWay = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i))
    b.fromBufferAttribute(position, index.getX(i + 1)).sub(a)
    c.fromBufferAttribute(position, index.getX(i + 2)).sub(a)
    n.fromBufferAttribute(normal, index.getX(i))
    const facing = b.cross(c)
    if (facing.length() > 1e-9 && facing.normalize().dot(n) < -0.2) wrongWay++
  }
  return { broken, wrongWay }
}

const fine = { broken: 0, wrongWay: 0 }

describe('machines', () => {
  it('builds closed plates that face outwards', () => {
    const plate = plateGeometry(
      (u, v, out) => out.set(u, v, 0),
      3,
      3,
      () => 0.1,
    )
    expect(problems(plate)).toEqual(fine)
    // A closed surface has the volume of the plate, whichever way it is added up.
    const position = plate.getAttribute('position')
    const index = plate.getIndex()!
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    let volume = 0
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1))
      c.fromBufferAttribute(position, index.getX(i + 2))
      volume += a.dot(b.cross(c)) / 6
    }
    expect(volume).toBeCloseTo(0.1)
  })

  it('builds a sound pump', () => {
    expect(problems(pumpBody(pump, cut, 40))).toEqual(fine)
    expect(problems(pumpRotor(pump))).toEqual(fine)
  })

  it('builds a sound turbine', () => {
    expect(problems(turbineCasing(turbine, TURBINE_CUT, 40))).toEqual(fine)
    expect(problems(turbineRotor(turbine))).toEqual(fine)
    expect(problems(bladeGeometry(1))).toEqual(fine)
    expect(problems(bladeGeometry(-1))).toEqual(fine)
  })

  it('sends coolant from the pump inlet to its outlet', () => {
    const path = pumpFlowPath(pump)
    const ports = pumpPorts(pump)
    const place = new Vector3()
    const direction = new Vector3()
    path.at(0, place, direction)
    expect(place.distanceTo(new Vector3(...ports.inlet))).toBeCloseTo(0)
    path.at(path.length, place, direction)
    expect(place.distanceTo(new Vector3(...ports.outlet))).toBeCloseTo(0)
  })

  it('keeps every turning blade, and drops fixed blades in the cut', () => {
    expect(bladePlaces(turbine, 'turning', TURBINE_CUT)).toHaveLength(6 * 24)
    const fixed = bladePlaces(turbine, 'fixed', TURBINE_CUT)
    const faces = cutFaces(TURBINE_CUT)
    const place = new Vector3()
    expect(fixed.length).toBeLessThan(6 * 24)
    for (const matrix of fixed) {
      place.setFromMatrixPosition(matrix)
      expect(cutDepth(faces, place.x, place.z)).toBeLessThan(0)
    }
  })

  it('gives steam more room as it expands', () => {
    const { radius } = turbineFlow(turbine)
    const area = (share: number) => radius(share)[1] ** 2 - radius(share)[0] ** 2
    expect(area(0.5)).toBeGreaterThan(area(0.1))
    expect(area(0.9)).toBeGreaterThan(area(0.5))
  })
})
