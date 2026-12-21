import { Canvas, events as pointerEvents, useThree, type RootStore } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { NeutralToneMapping } from 'three'
import { Backdrop, Floor } from './Backdrop'
import { CameraRig, type CameraHandle } from './CameraRig'
import type { Subject, View } from './framing'
import { keepSeenHits } from './hits'
import { LabelContext, type LabelTarget } from './labelContext'
import { createLabelStore } from './labelStore'
import { LabelTracker } from './LabelTracker'
import { showsTags, type LabelMode } from './labels'
import { createLabelView } from './labelView'
import { Lighting } from './Lighting'
import { StageFrame } from './StageFrame'
import { TagTracker } from './TagLayer'
import { createTagView } from './tagView'
import { createPalette, StageContext } from './palette'
import { RenderStats } from './RenderStats'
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
  /**
   * `hover`: a card names the part under the pointer. `tags`: also a name tag on every part. `none`:
   * no tags, and no card from the pointer. The parts list and a focused part still show their card.
   */
  readonly labelMode?: LabelMode
  /** The id of a labelled part to focus on as soon as it is added, for links to one part. */
  readonly defaultFocus?: string
  /**
   * Gets the cost of one whole frame twice a second. The canvas also carries it, with the memory in
   * use, as `data-draw-calls`, `data-triangles`, `data-geometries` and `data-textures`.
   */
  readonly onStats?: (drawCalls: number, triangles: number) => void
  /**
   * Adds a hidden element with `data-testid="render-stats"` that carries the same four numbers, so
   * that checks can read them on a page that does not show its own. Leave it off on `/dev/kit`.
   */
  readonly exposeStats?: boolean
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
  labelMode = 'hover',
  defaultFocus,
  onStats,
  exposeStats = false,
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
  const tagView = useMemo(() => createTagView(), [])
  useEffect(() => labels.setPointerHover(labelMode !== 'none'), [labels, labelMode])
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
  const stats = useRef<HTMLOutputElement>(null)
  return (
    <StageFrame
      camera={camera}
      labels={labels}
      labelView={labelView}
      tags={showsTags(labelMode) ? tagView : null}
      stats={exposeStats ? stats : null}
    >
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
          {showsTags(labelMode) && <TagTracker labels={labels} view={tagView} />}
          <StageStats onStats={onStats} element={stats} />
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

interface StageStatsProps extends Pick<StageProps, 'onStats'> {
  /** A page element that also gets the numbers, when the stage shows one. */
  readonly element: RefObject<HTMLOutputElement | null>
}

/** Puts the cost of each frame on the canvas, so that checks can read it from the page. */
function StageStats({ onStats, element }: StageStatsProps) {
  const get = useThree((state) => state.get)
  const onSample = (drawCalls: number, triangles: number) => {
    const { gl } = get()
    const { geometries, textures } = gl.info.memory
    const write = ({ dataset }: HTMLElement) => {
      dataset.drawCalls = String(drawCalls)
      dataset.triangles = String(triangles)
      dataset.geometries = String(geometries)
      dataset.textures = String(textures)
    }
    write(gl.domElement)
    if (element.current) write(element.current)
    onStats?.(drawCalls, triangles)
  }
  return <RenderStats onSample={onSample} />
}
