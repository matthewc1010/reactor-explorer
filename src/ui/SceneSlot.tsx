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
  /** A new key, such as a new reactor id, clears an earlier failure. */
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
  return (
    <SceneErrorBoundary resetKey={resetKey} fallback={<CanvasPlaceholder text={failedText} />}>
      <Suspense fallback={placeholder}>
        <Scene />
      </Suspense>
    </SceneErrorBoundary>
  )
}

interface BoundaryProps {
  readonly resetKey: string
  readonly fallback: ReactNode
  readonly children: ReactNode
}

export interface BoundaryState {
  readonly failed: boolean
  /** The reset key the failure belongs to. */
  readonly key: string
}

/** Catches a scene that throws. Exported for its tests. */
export class SceneErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false, key: this.props.resetKey }

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true }
  }

  /** A failure belongs to one key. When the key changes, the new scene gets a fresh start. */
  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): BoundaryState | null {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
