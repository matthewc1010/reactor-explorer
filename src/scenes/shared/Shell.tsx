import { useMemo } from 'react'
import type { Material } from 'three'
import type { Cut } from './cut'
import { cutFaceGeometry, revolve, type Profile } from './profile'
import { useDispose } from './useDispose'

interface ShellProps {
  /** Keep the object the same between renders. */
  readonly profile: Profile
  readonly cut: Cut
  /** Outline of the flat faces, when it differs from the body. */
  readonly faceProfile?: Profile
  readonly surface: Material
  /** For the flat faces that the cut leaves. */
  readonly section: Material
  readonly bevel?: number
  readonly segments?: number
  readonly castShadow?: boolean
}

/** Any thick, round part with a wedge cut out of it. Vessels, barrels, plates and tanks use it. */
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
  const body = useMemo(() => revolve(profile, cut, segments), [profile, cut, segments])
  const faces = useMemo(() => cutFaceGeometry(faceProfile, cut, bevel), [faceProfile, cut, bevel])
  useDispose(body, faces)
  return (
    <>
      <mesh geometry={body} material={surface} castShadow={castShadow} receiveShadow />
      {cut.sweep > 0 && <mesh geometry={faces} material={section} receiveShadow />}
    </>
  )
}
