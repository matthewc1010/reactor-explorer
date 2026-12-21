import type { ComponentType, ReactNode } from 'react'
import { Component, Suspense } from 'react'
import { CanvasPlaceholder } from './CanvasPlaceholder'

interface SceneSlotProps {
  /** The reactor's 3D scene, or null when it has none yet. It fills its parent. */
  readonly scene: ComponentType | null
  /** Shown while the scene loads, and in place of a scene that does not exist yet. */
  readonly placeholderText: string
  /** One plain sentence, shown on the placeholder when the scene cannot start. */
  readonly failedText: string
  /**
   * The reactor id. A new key mounts a new boundary, so a new reactor shows its own loading placeholder
   * at once, and an earlier failure is cleared.
   */
  readonly resetKey: string
}

/**
 * The canvas area of a reactor page. It loads the scene behind the placeholder. If the scene throws,
 * for example when the browser has no WebGL, the placeholder stays with a message, and the rest of the
 * page keeps working.
 */
export function SceneSlot({ scene: Scene, placeholderText, failedText, resetKey }: SceneSlotProps) {
  const placeholder = <CanvasPlaceholder text={placeholderText} />
  if (!Scene) return placeholder
  // The router moves between pages inside a transition. During a transition React keeps a boundary that
  // is already on screen showing its old content, so the old reactor's scene would stay until the new
  // one loaded. A boundary with a new key is new, and shows its placeholder at once.
  return (
    <SceneErrorBoundary key={resetKey} fallback={<CanvasPlaceholder text={failedText} />}>
      <Suspense fallback={placeholder}>
        <Scene />
      </Suspense>
    </SceneErrorBoundary>
  )
}

interface BoundaryProps {
  readonly fallback: ReactNode
  readonly children: ReactNode
}

export interface BoundaryState {
  readonly failed: boolean
}

/** Catches a scene that throws. Give it a key, so that a new reactor gets a fresh start. Exported for its tests. */
export class SceneErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false }

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
