import type { ReactNode } from 'react'
import { useState } from 'react'
import styles from './ReactorLayout.module.css'
import { SidePanel } from './SidePanel'

interface ReactorLayoutProps {
  /** Over the top left corner of the canvas on desktop, and above the canvas on phones. */
  readonly heading: ReactNode
  /** Fills the stage. Give it one element, such as the 3D canvas, that takes 100% of the width and height. */
  readonly canvas: ReactNode
  readonly controlsTitle: string
  readonly controls: ReactNode
  /** Stays in view on phones when the control sheet is closed. Meant for the SCRAM button. */
  readonly controlsAction?: ReactNode
  readonly explainer: ReactNode
}

/**
 * The frame of a reactor page. On desktop the canvas and the control panel fill the first screen and
 * the explainer starts below. On phones the control panel is a bottom sheet, and the canvas stays in
 * view above it while it is open.
 */
export function ReactorLayout({
  heading,
  canvas,
  controlsTitle,
  controls,
  controlsAction,
  explainer,
}: ReactorLayoutProps) {
  const [sheetOpen, setSheetOpen] = useState(false)

  return (
    <div className={styles.layout} data-sheet-open={sheetOpen}>
      <div className={styles.stage}>
        <div className={styles.canvas}>{canvas}</div>
        <div className={styles.heading}>{heading}</div>
      </div>
      <SidePanel
        title={controlsTitle}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        action={controlsAction}
      >
        {controls}
      </SidePanel>
      <div className={styles.explainer}>{explainer}</div>
    </div>
  )
}
