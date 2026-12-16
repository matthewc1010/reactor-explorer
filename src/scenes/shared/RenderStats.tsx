import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

/** The first few frames are not complete, because effects and textures are still starting. */
const FIRST_SAMPLE_S = 0.5

interface RenderStatsProps {
  /** Gets the cost of one whole frame, with every effect pass. Called twice a second. */
  readonly onSample: (drawCalls: number, triangles: number) => void
}

/** Reads `renderer.info`, so that a page can be checked against the render budget. */
export function RenderStats({ onSample }: RenderStatsProps) {
  const next = useRef(FIRST_SAMPLE_S)

  // Runs before anything else in the frame, so the counts are those of the last full frame.
  useFrame(({ gl: { info }, clock }) => {
    if (info.render.calls > 0 && clock.elapsedTime >= next.current) {
      next.current = clock.elapsedTime + 0.5
      onSample(info.render.calls, info.render.triangles)
    }
    // By default the counts restart at every pass, so a frame with effects would report only the last.
    info.autoReset = false
    info.reset()
  }, -1000)
  return null
}
