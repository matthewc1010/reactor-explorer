import type { ReactNode } from 'react'
import styles from './Button.module.css'

interface ButtonProps {
  readonly children: ReactNode
  readonly onClick: () => void
  /** Keeps its place in the tab order, so keyboard focus is not lost when it turns off. */
  readonly disabled?: boolean
  readonly describedBy?: string
}

export function Button({ children, onClick, disabled = false, describedBy }: ButtonProps) {
  return (
    <button
      type="button"
      className={styles.button}
      aria-disabled={disabled}
      aria-describedby={describedBy}
      onClick={() => {
        if (!disabled) onClick()
      }}
    >
      {children}
    </button>
  )
}
