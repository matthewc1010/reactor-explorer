import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Matrix4, Vector3 } from 'three'
import { cutDepth, cutFaces, NO_CUT, type Cut } from './cut'
import { createHeatTint } from './heatTint'
import { boreShader, siteAt } from './openings'
import { useStage, type Palette } from './palette'
import { patchMaterial } from './patchMaterial'
import { Shell } from './Shell'
import { createShellMetals } from './shellMetals'
import { SiteInstances } from './SiteInstances'
import type { Getter } from './types'
import { useDispose } from './useDispose'
import {
  bodyLinerProfile,
  bodyProfile,
  boltGeometry,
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
}

/** A thick steel vessel with a wedge cut out: lining, heads, bolted joint, nozzles and stand. */
export function Vessel({ spec, cut, getTemperature }: VesselProps) {
  const { palette, lowGraphics } = useStage()
  const parts = useMemo(
    () => ({
      body: bodyProfile(spec),
      bodyLiner: bodyLinerProfile(spec),
      head: headProfile(spec),
      headLiner: headLinerProfile(spec),
      skirt: skirtProfile(spec),
    }),
    [spec],
  )
  const wall = useMemo(
    () => createShellMetals(palette, 'shell', { key: 'bores', ...boreShader(spec.nozzles ?? []) }),
    [palette, spec],
  )
  const lining = useMemo(() => createLining(palette, spec.nozzles ?? []), [palette, spec])

  const boltRadius = spec.flange ? Math.min(0.055, spec.flange.width * 0.2) : 0.05
  const bolts = useMemo(
    () =>
      boltGeometry(
        spec.top?.shape === 'flat' ? spec.top.thickness : (spec.flange?.height ?? 1),
        boltRadius,
      ),
    [spec, boltRadius],
  )
  const boltSites = useMemo(() => {
    if (!spec.flange || !spec.top) return []
    const { bolts: count, width } = spec.flange
    const faces = cutFaces(cut)
    const radius = spec.innerRadius + spec.wall + width * 0.52
    return Array.from({ length: count }, (_, i) =>
      siteAt(cut.centre + ((i + 0.5) / count) * Math.PI * 2, radius),
    ).filter(([x, z]) => cutDepth(faces, x, z) < -boltRadius * 2)
  }, [spec, cut, boltRadius])
  useDispose(wall, lining, bolts)
  useFrame(() => lining.update(getTemperature()))

  const segments = lowGraphics ? 64 : 112
  return (
    <group>
      <Shell profile={parts.body} cut={cut} {...wall} segments={segments} />
      <Shell profile={parts.bodyLiner} cut={cut} {...lining} bevel={0.003} segments={segments} />
      {parts.head && <Shell profile={parts.head} cut={cut} {...wall} segments={segments} />}
      {parts.headLiner && (
        <Shell profile={parts.headLiner} cut={cut} {...lining} bevel={0.003} segments={segments} />
      )}
      {parts.skirt && (
        <Shell
          profile={parts.skirt}
          cut={cut}
          surface={palette.material.shell}
          section={palette.material.section}
          segments={segments}
        />
      )}
      <SiteInstances
        geometry={bolts}
        material={palette.material.polished}
        sites={boltSites}
        y={spec.height}
      />
      {spec.nozzles?.map((nozzle, i) => (
        <Nozzle key={i} vessel={spec} nozzle={nozzle} cut={cut} getTemperature={getTemperature} />
      ))}
    </group>
  )
}

interface NozzleProps {
  readonly vessel: VesselSpec
  readonly nozzle: NozzleSpec
  readonly cut: Cut
  readonly getTemperature: Getter
}

const HALF: Cut = { centre: 0, sweep: Math.PI }
const turnDifference = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

function Nozzle({ vessel, nozzle, cut, getTemperature }: NozzleProps) {
  const { palette } = useStage()
  const outside = useMemo(() => nozzleProfile(vessel, nozzle, 'body'), [vessel, nozzle])
  const face = useMemo(() => nozzleProfile(vessel, nozzle, 'face'), [vessel, nozzle])
  const inside = useMemo(() => nozzleLinerProfile(vessel, nozzle), [vessel, nozzle])
  const lining = useMemo(() => createLining(palette, []), [palette])
  useDispose(lining)
  useFrame(() => lining.update((nozzle.getTemperature ?? getTemperature)()))

  const { matrix, ownCut } = useMemo(() => {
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
  }, [cut, nozzle])

  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      <Shell
        profile={outside}
        faceProfile={face}
        cut={ownCut}
        surface={palette.material.shell}
        section={palette.material.section}
        segments={40}
      />
      <Shell profile={inside} cut={ownCut} {...lining} bevel={0.003} segments={40} />
    </group>
  )
}
