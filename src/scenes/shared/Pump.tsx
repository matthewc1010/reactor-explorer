import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Cut } from './cut'
import { Flow, type FlowValues } from './Flow'
import { createMachineMaterial } from './machineMaterial'
import { useStage } from './palette'
import type { Point3 } from './pipePath'
import { pumpArrows, pumpBody, pumpFlowPath, pumpRotor, type PumpSpec } from './pumpSpec'
import { Spinner } from './Spinner'
import { useDispose } from './useDispose'

interface PumpProps extends FlowValues {
  /** Keep the object the same between renders. */
  readonly spec: PumpSpec
  /** The part of the casing that is cut away, so that the impeller shows. */
  readonly cut: Cut
}

const FACING: Point3 = [0, 0, 1]

/** A coolant pump in three draw calls: the body, the impeller and the coolant going through. */
export function Pump({ spec, cut, ...flow }: PumpProps) {
  const { palette, lowGraphics } = useStage()
  const { getFlow, getInletTemperature } = flow
  const body = useMemo(() => pumpBody(spec, cut, lowGraphics ? 36 : 56), [spec, cut, lowGraphics])
  const rotor = useMemo(() => pumpRotor(spec), [spec])
  const steel = useMemo(
    () =>
      createMachineMaterial(palette, {
        bores: [{ angle: spec.outletAngle, y: 0, radius: spec.pipeRadius * 0.98 }],
      }),
    [palette, spec],
  )
  const rotorSteel = useMemo(() => createMachineMaterial(palette), [palette])
  const path = useMemo(() => pumpFlowPath(spec), [spec])
  const arrows = useMemo(() => pumpArrows(spec), [spec])
  useDispose(body, rotor, steel, rotorSteel)
  useFrame(() => steel.update(getInletTemperature(), getInletTemperature()))

  return (
    <>
      <mesh geometry={body} material={steel.material} castShadow receiveShadow />
      <Spinner getSpeed={getFlow} turnsPerS={1.3} spinUpS={0.4} runDownS={0.8} arrows={arrows}>
        <mesh geometry={rotor} material={rotorSteel.material} />
      </Spinner>
      <Flow
        {...flow}
        path={path}
        towards={FACING}
        radius={spec.pipeRadius * 0.55}
        grain={spec.pipeRadius * 0.8}
        body={false}
        count={240}
      />
    </>
  )
}
