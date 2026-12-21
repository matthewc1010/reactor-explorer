import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { DoubleSide, FrontSide, MeshStandardMaterial, Vector4, type Group } from 'three'
import { CUT_GLSL, cutFaces, keepOutsideCut, NO_CUT, sliceAt, type Cut } from './cut'
import { channelGeometry, fuelCorners, type FuelSpec } from './fuelSpec'
import { markCutForHits } from './hits'
import { patchMaterial, type Place } from './patchMaterial'
import { driveGeometry, rodGeometry, type RodSpec } from './rodSpec'
import { SiteInstances } from './SiteInstances'
import type { Getter, Site } from './types'
import { useDispose } from './useDispose'

/** Painted by vertex, so that a part with several metals is one draw call. Opens along `cut`. */
function createMetal(place: Place, metalness: number, roughness: number, cut: Cut = NO_CUT) {
  const faces = cutFaces(cut)
  const material = patchMaterial(
    new MeshStandardMaterial({
      vertexColors: true,
      metalness,
      roughness,
      envMapIntensity: 0.9,
      side: faces.mode === 0 ? FrontSide : DoubleSide,
    }),
    place,
    {
      key: 'painted-metal',
      uniforms: {
        uCutNormals: { value: new Vector4(...faces.fromNormal, ...faces.toNormal) },
        uCutMode: { value: faces.mode },
      },
      fragmentHead: CUT_GLSL,
      fragmentStart: 'if (cutDepth(vPlace.xz) > 0.001) discard;',
    },
  )
  return markCutForHits(material, faces, 0.001)
}

interface ControlRodsProps {
  readonly spec: RodSpec
  /** Rods that stand in the cut are left out. Rods on a cut face stay whole, so they can be seen. */
  readonly sites: readonly Site[]
  readonly cut: Cut
  /** Height of the bottom of the fuel. */
  readonly y: number
  /** Height of the fuel, which is also how far the rods travel. */
  readonly travel: number
  readonly from?: 'top' | 'bottom'
  /** 0 is fully in and 1 is fully out. The rods follow it exactly, with no smoothing of their own. */
  readonly getWithdrawal: Getter
}

/** One bank of control rods. All rods in a bank move together, in one draw call. */
export function ControlRods({
  spec,
  sites,
  cut,
  y,
  travel,
  from = 'top',
  getWithdrawal,
}: ControlRodsProps) {
  const bank = useRef<Group>(null)
  const geometry = useMemo(() => rodGeometry(spec), [spec])
  const material = useMemo(() => {
    // Blades are wide, so cut them in line with the rest. Thin rods stay whole.
    if (spec.kind !== 'blade') return createMetal('inside', 0.7, 0.36)
    const own = from === 'top' ? cut : { ...cut, centre: Math.PI - cut.centre }
    return createMetal('inside', 0.7, 0.36, own)
  }, [spec, cut, from])
  const kept = useMemo(() => keepOutsideCut(sites, cut), [sites, cut])
  useDispose(geometry, material)
  useFrame(() => {
    if (!bank.current) return
    const out = Math.min(1, Math.max(0, getWithdrawal())) * travel
    bank.current.position.y = from === 'top' ? y + out : y + travel - out
  })
  return (
    <group ref={bank} rotation-x={from === 'top' ? 0 : Math.PI}>
      <MirroredSites
        geometry={geometry}
        material={material}
        sites={kept}
        mirrored={from === 'bottom'}
      />
    </group>
  )
}

interface MirroredSitesProps {
  readonly geometry: Parameters<typeof SiteInstances>[0]['geometry']
  readonly material: Parameters<typeof SiteInstances>[0]['material']
  readonly sites: readonly Site[]
  readonly mirrored: boolean
}

/** Turning the group upside down also swaps front and back, so swap the sites back first. */
function MirroredSites({ geometry, material, sites, mirrored }: MirroredSitesProps) {
  const placed = useMemo(
    () => (mirrored ? sites.map(([x, z]): Site => [x, -z]) : sites),
    [sites, mirrored],
  )
  return <SiteInstances geometry={geometry} material={material} sites={placed} />
}

interface RodDrivesProps {
  readonly sites: readonly Site[]
  readonly cut: Cut
  /** Height of the mounting flange. */
  readonly y: number
  readonly height: number
  readonly radius: number
  /** How far the stem reaches back towards the core, through the vessel head. */
  readonly stem: number
  readonly from?: 'top' | 'bottom'
  /** Fewer triangles for each drive, for heads with many drives. */
  readonly light?: boolean
}

/** The housings that hold and move the rods. They stand on the head, or hang below the vessel. */
export function RodDrives({
  sites,
  cut,
  y,
  height,
  radius,
  stem,
  from = 'top',
  light = false,
}: RodDrivesProps) {
  const geometry = useMemo(
    () => driveGeometry(height, radius, stem, light),
    [height, radius, stem, light],
  )
  const material = useMemo(() => createMetal('outside', 0.65, 0.42), [])
  const kept = useMemo(() => keepOutsideCut(sites, cut), [sites, cut])
  useDispose(geometry, material)
  return (
    <group position-y={y} rotation-x={from === 'top' ? 0 : Math.PI}>
      <MirroredSites
        geometry={geometry}
        material={material}
        sites={kept}
        mirrored={from === 'bottom'}
      />
    </group>
  )
}

interface RodChannelsProps {
  /** The fuel that the channels stand among. They take its outline and height. */
  readonly fuel: FuelSpec
  readonly sites: readonly Site[]
  readonly cut: Cut
  /** Height of the bottom of the fuel. */
  readonly y: number
}

/**
 * Empty ducts that take the place of fuel assemblies, one for each rod that has a place of its own.
 * The cut opens them, so that the rod inside shows.
 */
export function RodChannels({ fuel, sites, cut, y }: RodChannelsProps) {
  const geometry = useMemo(() => channelGeometry(fuel), [fuel])
  const material = useMemo(() => createMetal('inside', 0.6, 0.4, cut), [cut])
  const kept = useMemo(() => {
    const corners = fuelCorners(fuel)
    return sites.filter((site) => sliceAt(cut, site, corners) !== 'removed')
  }, [fuel, sites, cut])
  useDispose(geometry, material)
  return <SiteInstances geometry={geometry} material={material} sites={kept} y={y} />
}
