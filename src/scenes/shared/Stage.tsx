import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useMemo, useRef, type ReactNode } from 'react'
import { NeutralToneMapping } from 'three'
import { Backdrop, Floor } from './Backdrop'
import { CameraRig, type CameraHandle } from './CameraRig'
import type { Subject, View } from './framing'
import { Lighting } from './Lighting'
import { StageFrame } from './StageFrame'
import { createPalette, StageContext } from './palette'
import { useDispose } from './useDispose'
import { useReducedMotion } from './useReducedMotion'

export interface StageProps {
  readonly subject: Subject
  /** Changing the view moves the camera. Keep the object the same between renders. */
  readonly view: View
  /** The side that the cut faces, in radians. Lights are placed around it. */
  readonly facing?: number
  /** Turns off bloom and shadows, draws fewer pixels, and tells parts to use less detail. */
  readonly lowGraphics?: boolean
  /** Defaults to the visitor's system setting. */
  readonly reducedMotion?: boolean
  /** Height of the floor in metres. Leave out for no floor. */
  readonly floorY?: number
  /** Describes the picture to people who use a screen reader. */
  readonly label: string
  readonly children: ReactNode
}

/** The canvas, lights, background, effects and camera that every reactor shares. Fills its parent. */
export function Stage({
  subject,
  view,
  facing = 0,
  lowGraphics = false,
  reducedMotion: reducedMotionOverride,
  floorY,
  label,
  children,
}: StageProps) {
  const systemReducedMotion = useReducedMotion()
  const reducedMotion = reducedMotionOverride ?? systemReducedMotion
  const palette = useMemo(() => createPalette(), [])
  useDispose(palette)
  const settings = useMemo(
    () => ({ palette, lowGraphics, reducedMotion }),
    [palette, lowGraphics, reducedMotion],
  )

  const camera = useRef<CameraHandle>(null)
  return (
    <StageFrame camera={camera}>
      <Canvas
        role="img"
        aria-label={label}
        dpr={lowGraphics ? 1 : [1, 2]}
        shadows="percentage"
        camera={{ fov: 28, near: 0.2, far: 400 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: NeutralToneMapping,
        }}
      >
        <StageContext value={settings}>
          <CameraRig ref={camera} subject={subject} view={view} />
          <Backdrop />
          <Lighting subject={subject} facing={facing} />
          {floorY !== undefined && <Floor y={floorY} radius={subject.width / 2} />}
          {children}
          {!lowGraphics && (
            <EffectComposer multisampling={4}>
              <Bloom
                mipmapBlur
                intensity={0.7}
                luminanceThreshold={0.85}
                luminanceSmoothing={0.3}
              />
              <Vignette offset={0.25} darkness={0.55} />
              <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            </EffectComposer>
          )}
        </StageContext>
      </Canvas>
    </StageFrame>
  )
}
