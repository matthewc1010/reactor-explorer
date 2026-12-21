import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Matrix4, Vector3, type BufferGeometry } from 'three'
import { cutDepth, cutFaces, NO_CUT, type Cut } from './cut'
import { createHeatTint } from './heatTint'
import { boreShader, siteAt } from './openings'
import { useStage, type Palette } from './palette'
import { patchMaterial } from './patchMaterial'
import { cutFaceGeometry, revolve } from './profile'
import { Shell } from './Shell'
import { createShellMetals } from './shellMetals'
import { SiteInstances } from './SiteInstances'
import { join } from './solids'
import type { Getter } from './types'
import { useDispose } from './useDispose'
import {
  bodyLinerProfile,
  bodyProfile,
  boltGeometry,
  boltLayout,
  headLinerProfile,
  headProfile,
  nozzleLinerProfile,
  nozzleProfile,
  skirtProfile,
  type NozzleSpec,
  type VesselSpec,
} from './vesselSpec'

/** Lining steel, coloured by temperature: softly on the inside, and strongly along the cut edge. */
function createLining(palette: Palette, bores: Parameters<typeof boreShader>[0]) {
  const holes = boreShader(bores)
  const soft = createHeatTint(0.06, 0.004)
  const strong = createHeatTint(0.9, 0.3)
  const surface = patchMaterial(palette.create('internal'), 'inside', {
    ...soft,
    key: 'lining-surface',
    uniforms: { ...holes.uniforms, ...soft.uniforms },
    fragmentHead: holes.fragmentHead + soft.fragmentHead,
    fragmentStart: holes.fragmentStart,
  })
  const section = patchMaterial(palette.create('section'), 'outside', {
    ...strong,
    key: 'lining-section',
    uniforms: { ...holes.uniforms, ...strong.uniforms },
    fragmentHead: holes.fragmentHead + strong.fragmentHead,
    fragmentStart: holes.fragmentStart,
  })
  return {
    surface,
    section,
    update(position: number) {
      soft.update(position)
      strong.update(position)
    },
    dispose() {
      surface.dispose()
      section.dispose()
    },
  }
}

interface VesselProps {
  readonly spec: VesselSpec
  readonly cut: Cut
  /** Position of the inside wall on the heat scale, 0 to 1. */
  readonly getTemperature: Getter
  /** Steps around a full turn at full graphics. Low graphics uses at most 64. */
  readonly segments?: number
}

/** A thick steel vessel with a wedge cut out: lining, heads, bolted joint, nozzles and stand. */
export function Vessel({ spec, cut, getTemperature, segments: fullSegments = 112 }: VesselProps) {
  const { palette, lowGraphics } = useStage()
  // The body and head share their metals, and so do the two linings, so each pair is one part.
  const parts = useMemo(() => {
    const head = headProfile(spec)
    const headLiner = headLinerProfile(spec)
    return {
      wall: head ? [bodyProfile(spec), head] : bodyProfile(spec),
      lining: headLiner ? [bodyLinerProfile(spec), headLiner] : bodyLinerProfile(spec),
      skirt: skirtProfile(spec),
    }
  }, [spec])
  const wall = useMemo(
    () => createShellMetals(palette, 'shell', { key: 'bores', ...boreShader(spec.nozzles ?? []) }),
    [palette, spec],
  )
  const lining = useMemo(() => createLining(palette, spec.nozzles ?? []), [palette, spec])

  const layout = useMemo(() => boltLayout(spec), [spec])
  const bolts = useMemo(() => (layout ? boltGeometry(layout) : null), [layout])
  const boltSites = useMemo(() => {
    if (!layout || !spec.flange) return []
    const count = spec.flange.bolts
    const faces = cutFaces(cut)
    return Array.from({ length: count }, (_, i) =>
      siteAt(cut.centre + ((i + 0.5) / count) * Math.PI * 2, layout.circle),
    ).filter(([x, z]) => cutDepth(faces, x, z) < -layout.radius * 2)
  }, [spec, cut, layout])
  useDispose(wall, lining, bolts)
  useFrame(() => lining.update(getTemperature()))

  const segments = lowGraphics ? Math.min(64, fullSegments) : fullSegments
  return (
    <group>
      <Shell profile={parts.wall} cut={cut} {...wall} segments={segments} />
      <Shell profile={parts.lining} cut={cut} {...lining} bevel={0.003} segments={segments} />
      {parts.skirt && (
        <Shell
          profile={parts.skirt}
          cut={cut}
          surface={palette.material.shell}
          section={palette.material.section}
          segments={segments}
        />
      )}
      {bolts && (
        <SiteInstances
          geometry={bolts}
          material={palette.material.polished}
          sites={boltSites}
          y={spec.height}
        />
      )}
      {spec.nozzles && spec.nozzles.length > 0 && (
        <Nozzles
          vessel={spec}
          cut={cut}
          getTemperature={getTemperature}
          segments={Math.max(24, Math.round(segments * NOZZLE_SHARE))}
        />
      )}
    </group>
  )
}

interface NozzlesProps {
  readonly vessel: VesselSpec
  readonly cut: Cut
  readonly getTemperature: Getter
  /** Steps around each nozzle. */
  readonly segments: number
}

const HALF: Cut = { centre: 0, sweep: Math.PI }
const turnDifference = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
/** A nozzle is narrow, so it needs fewer steps around than the vessel. */
const NOZZLE_SHARE = 0.36

/** Where a nozzle stands, and whether the cut opens it, because it lies on a cut face. */
function placeNozzle(nozzle: NozzleSpec, cut: Cut): { matrix: Matrix4; ownCut: Cut } {
  const faces = cutFaces(cut)
  const onFrom = faces.mode > 0 && turnDifference(nozzle.angle, faces.from) < 0.01
  const onTo = faces.mode > 0 && turnDifference(nozzle.angle, faces.to) < 0.01
  const [x, z] = siteAt(nozzle.angle, 1)
  const out = new Vector3(x, 0, z)
  // Turn the open half towards the wedge.
  const open = onFrom
    ? new Vector3(faces.fromNormal[0], 0, faces.fromNormal[1])
    : onTo
      ? new Vector3(faces.toNormal[0], 0, faces.toNormal[1])
      : new Vector3(0, 1, 0)
  const side = new Vector3().crossVectors(out, open)
  return {
    matrix: new Matrix4().makeBasis(side, out, open).setPosition(0, nozzle.y, 0),
    ownCut: onFrom || onTo ? HALF : NO_CUT,
  }
}

/** Joins pieces, or returns null when there are none. */
const joinAll = (pieces: BufferGeometry[]) => (pieces.length > 0 ? join(pieces) : null)

/**
 * Every nozzle, joined into as few draw calls as their metals allow: one for the outsides, one for the
 * cut faces, and two for the lining of each group of nozzles that shares a temperature.
 */
function Nozzles({ vessel, cut, getTemperature, segments }: NozzlesProps) {
  const { palette } = useStage()
  const built = useMemo(() => {
    const outsides: BufferGeometry[] = []
    const outsideFaces: BufferGeometry[] = []
    const groups = new Map<Getter, { surfaces: BufferGeometry[]; faces: BufferGeometry[] }>()
    for (const nozzle of vessel.nozzles ?? []) {
      const { matrix, ownCut } = placeNozzle(nozzle, cut)
      const getter = nozzle.getTemperature ?? getTemperature
      const group = groups.get(getter) ?? { surfaces: [], faces: [] }
      groups.set(getter, group)
      const inside = nozzleLinerProfile(vessel, nozzle)
      outsides.push(
        revolve(nozzleProfile(vessel, nozzle, 'body'), ownCut, segments).applyMatrix4(matrix),
      )
      group.surfaces.push(revolve(inside, ownCut, segments).applyMatrix4(matrix))
      if (ownCut.sweep > 0) {
        outsideFaces.push(
          cutFaceGeometry(nozzleProfile(vessel, nozzle, 'face'), ownCut).applyMatrix4(matrix),
        )
        group.faces.push(cutFaceGeometry(inside, ownCut, 0.003).applyMatrix4(matrix))
      }
    }
    const outside = join(outsides)
    const sectionFaces = joinAll(outsideFaces)
    const linings = [...groups].map(([getter, { surfaces, faces }]) => ({
      getter,
      surface: join(surfaces),
      faces: joinAll(faces),
      metal: createLining(palette, []),
    }))
    return {
      outside,
      outsideFaces: sectionFaces,
      linings,
      dispose() {
        outside.dispose()
        sectionFaces?.dispose()
        for (const { surface, faces, metal } of linings) {
          surface.dispose()
          faces?.dispose()
          metal.dispose()
        }
      },
    }
  }, [vessel, cut, getTemperature, palette, segments])
  useDispose(built)
  useFrame(() => {
    for (const { getter, metal } of built.linings) metal.update(getter())
  })

  return (
    <>
      <mesh geometry={built.outside} material={palette.material.shell} castShadow receiveShadow />
      {built.outsideFaces && (
        <mesh geometry={built.outsideFaces} material={palette.material.section} receiveShadow />
      )}
      {built.linings.map(({ surface, faces, metal }, i) => (
        <group key={i}>
          <mesh geometry={surface} material={metal.surface} receiveShadow />
          {faces && <mesh geometry={faces} material={metal.section} receiveShadow />}
        </group>
      ))}
    </>
  )
}
