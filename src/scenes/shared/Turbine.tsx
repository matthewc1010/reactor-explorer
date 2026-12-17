import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import type { BufferGeometry, InstancedMesh, Material, Matrix4 } from 'three'
import type { Cut } from './cut'
import { Flow, type FlowValues } from './Flow'
import { createMachineMaterial } from './machineMaterial'
import { useStage } from './palette'
import type { Point3 } from './pipePath'
import { Spinner } from './Spinner'
import {
  bladeGeometry,
  bladePlaces,
  TURBINE_CUT,
  turbineArrows,
  turbineBores,
  turbineCasing,
  turbineFlow,
  turbineRotor,
  type TurbineSpec,
} from './turbineSpec'
import { useDispose } from './useDispose'

interface TurbineProps extends FlowValues {
  /** Keep the object the same between renders. */
  readonly spec: TurbineSpec
  /** The part of the casing that is cut away. Angles go around the shaft: 0 faces +z, and -90° is up. */
  readonly cut?: Cut
}

const FACING: Point3 = [0, 0, 1]

/**
 * A turbine with its shaft along x, in five draw calls: casing, shaft, turning blades, fixed blades and
 * steam. `getFlow` is the steam or gas flow. The shaft is heavy, so it takes time to follow.
 */
export function Turbine({ spec, cut = TURBINE_CUT, ...flow }: TurbineProps) {
  const { palette, lowGraphics, reducedMotion } = useStage()
  const { getFlow, getInletTemperature, getOutletTemperature = getInletTemperature } = flow
  const casing = useMemo(
    () => turbineCasing(spec, cut, lowGraphics ? 48 : 72),
    [spec, cut, lowGraphics],
  )
  const rotor = useMemo(() => turbineRotor(spec), [spec])
  const turning = useMemo(() => bladeGeometry(1), [])
  const fixed = useMemo(() => bladeGeometry(-1), [])
  const turningPlaces = useMemo(() => bladePlaces(spec, 'turning', cut), [spec, cut])
  const fixedPlaces = useMemo(() => bladePlaces(spec, 'fixed', cut), [spec, cut])
  const steel = useMemo(() => {
    const { inlet, outlet } = turbineBores(spec)
    // A little smaller than the pipes, so that the holes do not reach the pipe walls.
    const bores = [inlet, outlet].map((bore) => ({ ...bore, radius: bore.radius * 0.98 }))
    return createMachineMaterial(palette, { bores, height: spec.length })
  }, [palette, spec])
  const bladeSteel = useMemo(
    () => createMachineMaterial(palette, { height: spec.length }),
    [palette, spec],
  )
  const { path, radius } = useMemo(() => turbineFlow(spec), [spec])
  const arrows = useMemo(() => turbineArrows(spec), [spec])
  useDispose(casing, rotor, turning, fixed, steel, bladeSteel)
  useFrame(() => {
    steel.update(getInletTemperature(), getOutletTemperature())
    bladeSteel.update(getInletTemperature(), getOutletTemperature())
  })

  return (
    <group rotation-z={-Math.PI / 2}>
      <mesh geometry={casing} material={steel.material} castShadow receiveShadow />
      <Blades geometry={fixed} material={bladeSteel.material} places={fixedPlaces} />
      <Spinner getSpeed={getFlow} turnsPerS={0.5} spinUpS={2.5} runDownS={7} arrows={arrows}>
        {/* The shaft is round, so the still shadow of it stays right while it turns. */}
        <mesh geometry={rotor} material={bladeSteel.material} castShadow receiveShadow />
        <Blades geometry={turning} material={bladeSteel.material} places={turningPlaces} />
      </Spinner>
      {/* With reduced motion, the arrows around the shaft show that steam is coming through. */}
      {!reducedMotion && (
        <Flow
          {...flow}
          path={path}
          radius={radius}
          towards={FACING}
          turns={0.35}
          grain={spec.inletPipe * 1.7}
          body={false}
          count={300}
        />
      )}
    </group>
  )
}

interface BladesProps {
  readonly geometry: BufferGeometry
  readonly material: Material
  readonly places: readonly Matrix4[]
}

/** Blades cast no shadows, because a still shadow of a turning blade would look wrong. */
function Blades({ geometry, material, places }: BladesProps) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const blades = mesh.current
    if (!blades) return
    places.forEach((place, i) => blades.setMatrixAt(i, place))
    blades.instanceMatrix.needsUpdate = true
    blades.computeBoundingSphere()
  }, [geometry, material, places])
  return (
    <instancedMesh
      key={places.length}
      ref={mesh}
      args={[geometry, material, places.length]}
      receiveShadow
    />
  )
}
