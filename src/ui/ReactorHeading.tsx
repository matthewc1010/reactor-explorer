import type { ReactNode } from 'react'
import type { ReactorMeta } from '../data/types'
import styles from './ReactorHeading.module.css'
import { COOLANT_NAMES, REACTOR_PAGE } from './text'

interface ReactorHeadingProps {
  readonly title: string
  readonly reactor: ReactorMeta
  readonly children?: ReactNode
}

export function ReactorHeading({ title, reactor, children }: ReactorHeadingProps) {
  return (
    <div className={styles.heading}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.coolant}>
        {REACTOR_PAGE.coolant}: <strong>{COOLANT_NAMES[reactor.coolant]}</strong>
      </p>
      {children}
    </div>
  )
}
