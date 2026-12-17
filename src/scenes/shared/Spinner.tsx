import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  type Group,
} from 'three'
import { coast } from './motion'
import { useStage } from './palette'
import type { Getter } from './types'
import { useDispose } from './useDispose'

interface SpinnerProps {
  /** Speed as a fraction of rated. */
  readonly getSpeed: Getter
  /**
   * Turns each second at rated speed. Real machines turn 25 to 60 times a second, which looks like a
   * blur or even like standing still. Keep it low enough that a blade moves less than half the gap to
   * the next one in a frame, or it will seem to turn backwards.
   */
  readonly turnsPerS: number
  /** Time to get up to speed and to run down, in seconds. 0 follows the speed exactly. */
  readonly spinUpS?: number
  readonly runDownS?: number
  /** A band around the shaft for arrows that stand in for the movement when motion is reduced. */
  readonly arrows: { readonly y: number; readonly radius: number; readonly height: number }
  readonly children: ReactNode
}

/** Turns its children around the y axis. With reduced motion it stays still and shows arrows instead. */
export function Spinner({
  getSpeed,
  turnsPerS,
  spinUpS = 0,
  runDownS = 0,
  arrows,
  children,
}: SpinnerProps) {
  const { reducedMotion } = useStage()
  const rotor = useRef<Group>(null)
  const marks = useRef<Group>(null)
  const speed = useRef<number | null>(null)

  useFrame((_, delta) => {
    const goal = Math.max(0, getSpeed())
    speed.current =
      speed.current === null ? goal : coast(speed.current, goal, delta, spinUpS, runDownS)
    if (marks.current) marks.current.visible = reducedMotion && speed.current > 0.01
    if (rotor.current && !reducedMotion) {
      const turn = speed.current * turnsPerS * Math.min(delta, 0.1) * Math.PI * 2
      rotor.current.rotation.y = (rotor.current.rotation.y + turn) % (Math.PI * 2)
    }
  })

  return (
    <>
      <group ref={rotor}>{children}</group>
      <group ref={marks} visible={false} position-y={arrows.y}>
        <SpinArrows radius={arrows.radius} height={arrows.height} />
      </group>
    </>
  )
}

/** Three arrows that wrap around a shaft in the direction that it turns. */
function SpinArrows({ radius, height }: { readonly radius: number; readonly height: number }) {
  const geometry = useMemo(() => {
    const position: number[] = []
    const index: number[] = []
    const steps = 10
    const sweep = 1.35
    const neck = 0.66
    for (let k = 0; k < 3; k++) {
      const start = (k / 3) * Math.PI * 2
      const base = position.length / 3
      const put = (share: number, y: number) => {
        const angle = start + sweep * share
        position.push(Math.sin(angle) * radius, y * height, Math.cos(angle) * radius)
      }
      for (let i = 0; i <= steps; i++) {
        put((neck * i) / steps, -0.2)
        put((neck * i) / steps, 0.2)
      }
      for (let i = 0; i < steps; i++) {
        const a = base + i * 2
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
      // The head is made of thin strips, so that it follows the curve.
      const head = position.length / 3
      for (let i = 0; i <= 4; i++) {
        put(neck + ((1 - neck) * i) / 4, -0.5 * (1 - i / 4))
        put(neck + ((1 - neck) * i) / 4, 0.5 * (1 - i / 4))
      }
      for (let i = 0; i < 4; i++) {
        const a = head + i * 2
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
    const made = new BufferGeometry()
    made.setAttribute('position', new Float32BufferAttribute(position, 3))
    made.setIndex(index)
    return made
  }, [radius, height])
  const material = useMemo(() => new MeshBasicMaterial({ color: '#a9dcff', side: DoubleSide }), [])
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} raycast={() => null} />
}
