import { Environment, Lightformer } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { DirectionalLight } from 'three'
import type { Subject } from './framing'
import { useStage } from './palette'

interface LightingProps {
  readonly subject: Subject
  /** The side that the visitor looks from, in radians. Lights are placed around it. */
  readonly facing: number
}

/**
 * A photo studio at night: one warm key light that casts shadows, a cool rim light from behind, and
 * soft panels that only show up as reflections in the metal. The panels are drawn in code.
 */
export function Lighting({ subject, facing }: LightingProps) {
  const { lowGraphics } = useStage()
  const key = useRef<DirectionalLight>(null)
  const size = Math.max(subject.width, subject.height)
  const [x, y, z] = subject.centre
  const reach = size * 0.75

  useEffect(() => {
    const light = key.current
    if (!light) return
    light.target.position.set(x, y, z)
    light.target.updateMatrixWorld()
    light.shadow.camera.updateProjectionMatrix()
  }, [x, y, z, reach, lowGraphics])

  return (
    <>
      <group position={[x, y, z]} rotation-y={facing}>
        <directionalLight
          ref={key}
          position={[-size * 0.75, size * 1.05, size * 1.25]}
          color="#ffe9d2"
          intensity={3.6}
          castShadow={!lowGraphics}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-reach}
          shadow-camera-right={reach}
          shadow-camera-top={reach}
          shadow-camera-bottom={-reach}
          shadow-camera-near={size * 0.2}
          shadow-camera-far={size * 3.2}
          shadow-bias={-0.0004}
          shadow-normalBias={0.03}
          shadow-radius={5}
        />
        <directionalLight position={[size, size * 0.7, -size]} color="#b4cdf0" intensity={2.1} />
        <directionalLight
          position={[-size, size * 0.1, -size * 0.8]}
          color="#8aa9d8"
          intensity={1.1}
        />
      </group>
      {/* One size for both settings: changing it leaves the old maps in memory. Drawn only once. */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#070b12']} />
        <group rotation-y={facing}>
          <Lightformer
            form="rect"
            intensity={3.2}
            color="#fff1e0"
            position={[-7, 4, 6]}
            scale={[3, 9, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.1}
            color="#cfe2ff"
            position={[8, 2, 4]}
            scale={[1.4, 10, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={3}
            color="#a9c6f2"
            position={[7, 3, -7]}
            scale={[2, 10, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.5}
            color="#dbe8ff"
            position={[0, 10, 0]}
            rotation-x={Math.PI / 2}
            scale={[9, 9, 1]}
          />
          <Lightformer
            form="rect"
            intensity={0.5}
            color="#9fc0e8"
            position={[0, -2, 10]}
            scale={[12, 3, 1]}
            target={[0, 0, 0]}
          />
        </group>
      </Environment>
      <StillShadows />
    </>
  )
}

/**
 * Draws the shadow map only when parts are added or removed, because the parts that cast shadows do
 * not move. This saves drawing the whole scene twice in every frame.
 */
function StillShadows() {
  const { lowGraphics } = useStage()
  const seen = useRef(-1)
  useEffect(() => {
    // Turning shadows back on starts with an empty shadow map.
    seen.current = -1
  }, [lowGraphics])
  useFrame(({ gl }) => {
    const { geometries } = gl.info.memory
    gl.shadowMap.autoUpdate = false
    if (geometries === seen.current) return
    seen.current = geometries
    gl.shadowMap.needsUpdate = true
  })
  return null
}
