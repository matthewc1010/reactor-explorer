import type { ReactNode } from 'react'
import styles from './TextPage.module.css'
import { usePageTitle } from './usePageTitle'

interface TextPageProps {
  readonly title: string
  /** The browser tab title. Null for the home page, which uses the site name alone. */
  readonly tabTitle?: string | null
  readonly intro: ReactNode
  readonly children?: ReactNode
}

/** A page without a canvas: a heading and a short intro, with the main content beside it on desktop. */
export function TextPage({ title, tabTitle = title, intro, children }: TextPageProps) {
  usePageTitle(tabTitle ?? undefined)
  return (
    <div className={styles.page}>
      <div className={styles.intro}>
        <h1>{title}</h1>
        {intro}
      </div>
      {children}
    </div>
  )
}
