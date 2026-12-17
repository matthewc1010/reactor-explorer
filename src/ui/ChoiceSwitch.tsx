import type { CSSProperties } from 'react'
import { useId } from 'react'
import styles from './ChoiceSwitch.module.css'

export interface Choice<T extends string | number> {
  readonly value: T
  /** What the button shows. */
  readonly label: string
  /** What a screen reader says, when the label alone is not clear. */
  readonly spoken?: string
  readonly style?: CSSProperties
}

interface ChoiceSwitchProps<T extends string | number> {
  readonly label: string
  /** Show the label above the buttons. Otherwise only screen readers get it. */
  readonly showLabel?: boolean
  readonly choices: readonly Choice<T>[]
  readonly value: T
  readonly onChange: (value: T) => void
}

/**
 * One of a few choices, as a row of buttons. They are radio buttons, so the arrow keys move between
 * them, and the chosen one is marked by a line as well as by colour.
 */
export function ChoiceSwitch<T extends string | number>({
  label,
  showLabel = false,
  choices,
  value,
  onChange,
}: ChoiceSwitchProps<T>) {
  const name = useId()
  return (
    <fieldset className={styles.group}>
      <legend className={showLabel ? styles.legend : 'visually-hidden'}>{label}</legend>
      <div className={`glass ${styles.switch}`}>
        {choices.map((choice) => (
          <label key={choice.value} className={styles.option} style={choice.style}>
            <input
              type="radio"
              className="visually-hidden"
              name={name}
              value={choice.value}
              checked={choice.value === value}
              aria-label={choice.spoken}
              onChange={() => onChange(choice.value)}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
