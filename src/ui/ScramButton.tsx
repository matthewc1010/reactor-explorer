import { useId } from 'react'
import styles from './ScramButton.module.css'
import { StatusIcon } from './StatusIcon'
import { CONTROLS } from './text'

interface ScramButtonProps {
  /** True once the reactor has shut down, by hand or by itself. */
  readonly active: boolean
  readonly onScram: () => void
}

/** The emergency shutdown. It acts on the first press. It fits in the header of the control sheet. */
export function ScramButton({ active, onScram }: ScramButtonProps) {
  const id = useId()
  return (
    <>
      <button
        type="button"
        className={styles.scram}
        aria-disabled={active}
        aria-describedby={id}
        onClick={() => {
          if (!active) onScram()
        }}
      >
        {active && <StatusIcon level="scram" />}
        {active ? CONTROLS.scrammed : CONTROLS.scram}
      </button>
      <span id={id} hidden>
        {CONTROLS.scramHelp}
      </span>
    </>
  )
}
