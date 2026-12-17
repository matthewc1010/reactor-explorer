import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { CoolantId } from '../../data/types'
import { arrowPlaces, type Span } from './arrowPlaces'
import { coolantLook, coolantPhase, type Phase } from './coolantLook'
import {
  createBodyMaterial,
  createFlowState,
  createParticles,
  type FlowRadius,
} from './flowMaterials'
import { useStage } from './palette'
import { fluidGeometry } from './pipeGeometry'
import type { FlowPath, Point3 } from './pipePath'
import type { Getter } from './types'
import { useDispose } from './useDispose'

export interface FlowValues {
  readonly coolant: CoolantId
  /** Defaults to the usual state of the coolant. Set `steam` for water that has boiled. */
  readonly phase?: Phase
  /** Flow as a fraction of rated. Nothing moves at 0. */
  readonly getFlow: Getter
  /** Positions on the heat scale, 0 to 1, where the flow comes in and goes out. */
  readonly getInletTemperature: Getter
  /** Defaults to the inlet temperature. */
  readonly getOutletTemperature?: Getter
  /** How fast it looks at rated flow, in m/s. Not the real speed, which would be a blur. */
  readonly speed?: number
}

interface FlowProps extends FlowValues {
  readonly path: FlowPath
  readonly towards: Point3
  /** Radius of the stream, or a function for flow that changes size or goes around a shaft. */
  readonly radius: number | ((share: number) => FlowRadius)
  /** Turns around the path from start to end. */
  readonly turns?: number
  /** Size of the particles, as the radius of a pipe that would have the same ones. */
  readonly grain?: number
  /** Draws the coolant as a solid body too. Leave it out inside machines. */
  readonly body?: boolean
  /** Parts of the path where arrows can be seen with reduced motion. The whole path by default. */
  readonly arrowSpans?: readonly Span[]
  /** Number of particles at full graphics. Worked out from the size by default. */
  readonly count?: number
}

const MOST_PARTICLES = 420

/** Moving coolant: one draw call for the particles, and one more for the body. */
export function Flow({
  path,
  towards,
  radius,
  turns = 0,
  grain,
  body = true,
  count,
  arrowSpans,
  coolant,
  phase = coolantPhase(coolant),
  getFlow,
  getInletTemperature,
  getOutletTemperature = getInletTemperature,
  speed = 2.2,
}: FlowProps) {
  const { palette, lowGraphics, reducedMotion } = useStage()
  const look = useMemo(() => coolantLook(coolant, phase), [coolant, phase])
  const state = useMemo(() => createFlowState(palette, look, path.length), [palette, look, path])

  const particles = useMemo(() => {
    const radiusAt = typeof radius === 'number' ? (): FlowRadius => [0, radius] : radius
    const largestRadius = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((share) => radiusAt(share)[1]))
    const wanted = count ?? Math.round(path.length * (12 + look.particles * largestRadius))
    const moving = Math.min(MOST_PARTICLES, Math.round(wanted * (lowGraphics ? 0.4 : 1)))
    return createParticles(state, {
      path,
      towards,
      radiusAt,
      largestRadius,
      grain: grain ?? largestRadius,
      turns,
      look,
      phase,
      starts: reducedMotion
        ? arrowPlaces(arrowSpans ?? [[0, path.length]], (grain ?? largestRadius) * 4.5).map(
            (place) => place / path.length,
          )
        : Array.from({ length: moving }, (_, i) => (i + 0.5) / moving),
      kind: reducedMotion ? 'still' : 'moving',
    })
  }, [
    state,
    path,
    towards,
    radius,
    turns,
    look,
    phase,
    grain,
    count,
    arrowSpans,
    lowGraphics,
    reducedMotion,
  ])

  const solid = useMemo(
    () =>
      body && typeof radius === 'number'
        ? fluidGeometry(path, radius, towards, lowGraphics ? 14 : 20)
        : null,
    [body, path, radius, towards, lowGraphics],
  )
  const solidMaterial = useMemo(() => createBodyMaterial(state, look, phase), [state, look, phase])
  useDispose(particles, solidMaterial)
  useDispose(solid)

  useFrame((_, delta) => {
    const rate = Math.max(0, getFlow())
    state.update(
      rate,
      reducedMotion ? 0 : rate * speed,
      delta,
      getInletTemperature(),
      getOutletTemperature(),
    )
  })

  return (
    <>
      <mesh
        geometry={particles.geometry}
        material={particles.material}
        renderOrder={reducedMotion ? 6 : 0}
        raycast={() => null}
      />
      {solid && (
        <mesh geometry={solid} material={solidMaterial} renderOrder={5} raycast={() => null} />
      )}
    </>
  )
}
