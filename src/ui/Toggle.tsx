import { useId } from 'react'
import { CONTROLS } from './text'
import styles from './Toggle.module.css'

interface ToggleProps {
  readonly label: string
  readonly help?: string
  readonly on: boolean
  readonly onChange: (on: boolean) => void
}

/** An on and off switch. The state is a word as well as a position. */
export function Toggle({ label, help, on, onChange }: ToggleProps) {
  const id = useId()
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        aria-describedby={help && id}
        className={styles.toggle}
        onClick={() => onChange(!on)}
      >
        <span className={styles.label}>{label}</span>
        <span className={styles.state}>{on ? CONTROLS.on : CONTROLS.off}</span>
        <span className={styles.track} />
      </button>
      {help && (
        <p id={id} className={styles.help}>
          {help}
        </p>
      )}
    </div>
  )
}
