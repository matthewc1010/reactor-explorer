import { useId } from 'react'
import { getReactorMeta } from '../data/catalog'
import type { ReactorId } from '../data/types'
import { accentStyle } from './accent'
import styles from './VariantSwitch.module.css'

interface VariantSwitchProps {
  readonly label: string
  readonly variants: readonly ReactorId[]
  readonly value: ReactorId
  readonly onChange: (id: ReactorId) => void
}

/** Picks one of the reactors that share a page. Radio buttons, so the arrow keys work. */
export function VariantSwitch({ label, variants, value, onChange }: VariantSwitchProps) {
  const name = useId()
  return (
    <fieldset className={`glass ${styles.switch}`}>
      <legend className="visually-hidden">{label}</legend>
      {variants.map((id) => {
        const { shortName, coolant } = getReactorMeta(id)
        return (
          <label key={id} className={styles.option} style={accentStyle(coolant)}>
            <input
              type="radio"
              className="visually-hidden"
              name={name}
              value={id}
              checked={id === value}
              onChange={() => onChange(id)}
            />
            {shortName}
          </label>
        )
      })}
    </fieldset>
  )
}
