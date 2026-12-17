import { Canvas, events as pointerEvents, type RootStore } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { NeutralToneMapping } from 'three'
import { Backdrop, Floor } from './Backdrop'
import { CameraRig, type CameraHandle } from './CameraRig'
import type { Subject, View } from './framing'
import { keepSeenHits } from './hits'
import { LabelContext, type LabelTarget } from './labelContext'
import { createLabelStore } from './labelStore'
import { LabelTracker } from './LabelTracker'
import { createLabelView } from './labelView'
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
  /** The id of a labelled part to focus on as soon as it is added, for links to one part. */
  readonly defaultFocus?: string
  readonly children: ReactNode
}

/** Pointer events that skip what cannot be seen: hidden parts, and parts of a mesh in the cut. */
const stageEvents = (store: RootStore) => ({ ...pointerEvents(store), filter: keepSeenHits })

/** The canvas, lights, background, effects and camera that every reactor shares. Fills its parent. */
export function Stage({
  subject,
  view,
  facing = 0,
  lowGraphics = false,
  reducedMotion: reducedMotionOverride,
  floorY,
  label,
  defaultFocus,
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

  const labels = useMemo(() => createLabelStore<LabelTarget>(), [])
  const labelView = useMemo(() => createLabelView(), [])
  // A new subject or view is a new picture, so let go of the focused part.
  useEffect(() => labels.focus(null), [labels, subject, view])
  useEffect(() => {
    if (!defaultFocus) return
    const tryFocus = () => {
      if (!labels.label(defaultFocus)) return
      stop()
      labels.focus(defaultFocus)
    }
    const stop = labels.subscribe(tryFocus)
    tryFocus()
    return stop
  }, [labels, defaultFocus])

  const camera = useRef<CameraHandle>(null)
  return (
    <StageFrame camera={camera} labels={labels} labelView={labelView}>
      <Canvas
        role="img"
        aria-label={label}
        events={stageEvents}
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
          <CameraRig ref={camera} subject={subject} view={view} labels={labels} />
          <LabelTracker labels={labels} view={labelView} />
          <Backdrop />
          <Lighting subject={subject} facing={facing} />
          {floorY !== undefined && <Floor y={floorY} radius={subject.width / 2} />}
          <LabelContext value={labels}>{children}</LabelContext>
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
