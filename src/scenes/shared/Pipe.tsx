import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { Span } from './arrowPlaces'
import { Flow, type FlowValues } from './Flow'
import { createMachineMaterial } from './machineMaterial'
import { useStage } from './palette'
import { pipeGeometry, pipeWall, type PipeOpening } from './pipeGeometry'
import type { FlowPath, Point3 } from './pipePath'
import { useDispose } from './useDispose'

const NO_OPENINGS: readonly PipeOpening[] = []
const NO_FLANGES: readonly number[] = []

export interface PipeProps extends FlowValues {
  /** From `pipePath`. Keep it the same between renders. */
  readonly path: FlowPath
  /** Inside radius. */
  readonly radius: number
  /** Thickness of the wall. Matches vessel nozzles of the same radius by default. */
  readonly wall?: number
  /** The direction that slots face. Usually towards the camera. */
  readonly towards: Point3
  /** Slots that show the flow. A pipe without any is closed. */
  readonly openings?: readonly PipeOpening[]
  /** Distances along the pipe of bolted joints. */
  readonly flanges?: readonly number[]
}

/** A steel pipe with coolant inside: three draw calls, or one when it is closed. */
export function Pipe({
  path,
  radius,
  wall = pipeWall(radius),
  towards,
  openings = NO_OPENINGS,
  flanges = NO_FLANGES,
  ...flow
}: PipeProps) {
  const { palette, lowGraphics } = useStage()
  const geometry = useMemo(
    () => pipeGeometry({ path, radius, wall, towards, openings, flanges }, lowGraphics ? 18 : 28),
    [path, radius, wall, towards, openings, flanges, lowGraphics],
  )
  const arrowSpans = useMemo(
    () => openings.map(({ from = 0, to = path.length }): Span => [from, to]),
    [openings, path],
  )
  const steel = useMemo(() => createMachineMaterial(palette), [palette])
  useDispose(geometry, steel)
  const { getInletTemperature, getOutletTemperature = getInletTemperature } = flow
  useFrame(() => steel.update(getInletTemperature(), getOutletTemperature()))

  return (
    <>
      <mesh geometry={geometry} material={steel.material} castShadow receiveShadow />
      {openings.length > 0 && (
        <Flow
          {...flow}
          path={path}
          towards={towards}
          radius={radius * 0.94}
          arrowSpans={arrowSpans}
        />
      )}
    </>
  )
}
