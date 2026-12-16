import { useId } from 'react'
import type { ActionControl } from '../data/types'
import styles from './ActionButton.module.css'
import { Button } from './Button'
import { CONTROLS } from './text'
import { Toggle } from './Toggle'

interface ActionButtonProps {
  readonly control: ActionControl
  /** True while the engine runs the action. */
  readonly active: boolean
  readonly onChange: (active: boolean) => void
}

/** A demonstration: a switch if it stays on, or a button if it runs once. */
export function ActionButton({ control, active, onChange }: ActionButtonProps) {
  const id = useId()
  const { label, help } = control
  if (control.behaviour === 'toggle')
    return <Toggle label={label} help={help} on={active} onChange={onChange} />
  return (
    <div className={styles.action}>
      <Button disabled={active} describedBy={id} onClick={() => onChange(true)}>
        {active ? `${label}: ${CONTROLS.running}` : label}
      </Button>
      <p id={id} className={styles.help}>
        {help}
      </p>
    </div>
  )
}
