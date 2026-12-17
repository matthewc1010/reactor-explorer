import type { ReactNode } from 'react'
import styles from './Panel.module.css'

interface PanelProps {
  readonly title?: string
  readonly children: ReactNode
}

/** A glass panel. */
export function Panel({ title, children }: PanelProps) {
  return (
    <section className={`glass ${styles.panel}`}>
      {title && <h3 className={styles.title}>{title}</h3>}
      {children}
    </section>
  )
}
