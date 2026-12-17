import { Float32BufferAttribute, type BufferGeometry } from 'three'

/** What a surface is made of. One machine can use them all and still be one draw call. */
export const FACE = {
  /** Dark painted steel outside. */
  shell: 0,
  /** Bright machined steel where a part is cut open. */
  section: 1,
  /** Steel that touches the coolant, softly coloured by temperature. */
  lining: 2,
  /** The thin edge of the lining, strongly coloured by temperature. */
  heat: 3,
  /** Nearly black fittings. */
  dark: 4,
  /** Polished steel. */
  steel: 5,
  /** Lighter paint, for motors and bearings. */
  paint: 6,
  /** Blades, coloured by the temperature of the steam or gas around them. */
  blade: 7,
  /** Bronze, for impellers, so that they stand out from the steel around them. */
  bronze: 8,
} as const

export type Face = (typeof FACE)[keyof typeof FACE]

/** Marks a geometry for `createMachineMaterial`, and fills in what it lacks. */
export function withFace(geometry: BufferGeometry, face: Face, along = 0): BufferGeometry {
  const { count } = geometry.getAttribute('position')
  const filled = (value: number) =>
    new Float32BufferAttribute(new Float32Array(count).fill(value), 1)
  geometry.setAttribute('aFace', filled(face))
  if (!geometry.hasAttribute('aAlong')) geometry.setAttribute('aAlong', filled(along))
  if (!geometry.hasAttribute('uv')) {
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  return geometry
}
