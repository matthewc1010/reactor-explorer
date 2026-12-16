import { useLayoutEffect, useRef } from 'react'
import { Matrix4, type BufferGeometry, type InstancedMesh, type Material } from 'three'
import type { Site } from './types'

interface SiteInstancesProps {
  readonly geometry: BufferGeometry
  readonly material: Material
  readonly sites: readonly Site[]
  readonly y?: number
  /** Turns each copy so that its +z side faces away from the axis. */
  readonly faceOut?: boolean
  readonly castShadow?: boolean
  readonly receiveShadow?: boolean
}

/** Many copies of one part in one draw call. */
export function SiteInstances({
  geometry,
  material,
  sites,
  y = 0,
  faceOut = false,
  castShadow = false,
  receiveShadow = true,
}: SiteInstancesProps) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const instances = mesh.current
    if (!instances) return
    const matrix = new Matrix4()
    sites.forEach(([x, z], i) => {
      if (faceOut) matrix.makeRotationY(Math.atan2(x, z))
      instances.setMatrixAt(i, matrix.setPosition(x, y, z))
    })
    instances.instanceMatrix.needsUpdate = true
    instances.computeBoundingSphere()
  }, [sites, y, faceOut, geometry, material])

  if (sites.length === 0) return null
  return (
    <instancedMesh
      // The number of copies is fixed when the mesh is made.
      key={sites.length}
      ref={mesh}
      args={[geometry, material, sites.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  )
}
