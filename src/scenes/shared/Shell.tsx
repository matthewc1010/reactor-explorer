import { useMemo } from 'react'
import type { BufferGeometry, Material } from 'three'
import type { Cut } from './cut'
import { cutFaceGeometry, revolve, type Profile } from './profile'
import { join } from './solids'
import { useDispose } from './useDispose'

/** One cross section, or several that share their metals and are drawn together. */
export type Profiles = Profile | readonly Profile[]

interface ShellProps {
  /** Keep the object or array the same between renders. */
  readonly profile: Profiles
  readonly cut: Cut
  /** Outline of the flat faces, when it differs from the body. Give one for each profile. */
  readonly faceProfile?: Profiles
  readonly surface: Material
  /** For the flat faces that the cut leaves. */
  readonly section: Material
  readonly bevel?: number
  readonly segments?: number
  readonly castShadow?: boolean
}

const listOf = (profiles: Profiles): readonly Profile[] =>
  Array.isArray(profiles) ? profiles : [profiles as Profile]

/** Builds one geometry for each profile and joins them, so that they take one draw call. */
function joined(profiles: Profiles, build: (profile: Profile) => BufferGeometry): BufferGeometry {
  const pieces = listOf(profiles).map(build)
  return pieces.length === 1 ? pieces[0]! : join(pieces)
}

/**
 * Any thick, round part with a wedge cut out of it. Vessels, barrels, plates and tanks use it. Several
 * profiles with the same metals make one part, in two draw calls.
 */
export function Shell({
  profile,
  faceProfile = profile,
  cut,
  surface,
  section,
  bevel,
  segments,
  castShadow = true,
}: ShellProps) {
  const body = useMemo(
    () => joined(profile, (each) => revolve(each, cut, segments)),
    [profile, cut, segments],
  )
  const faces = useMemo(
    () => joined(faceProfile, (each) => cutFaceGeometry(each, cut, bevel)),
    [faceProfile, cut, bevel],
  )
  useDispose(body, faces)
  return (
    <>
      <mesh geometry={body} material={surface} castShadow={castShadow} receiveShadow />
      {cut.sweep > 0 && <mesh geometry={faces} material={section} receiveShadow />}
    </>
  )
}
