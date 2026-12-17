import { getReactorMeta } from '../data/catalog'
import type { ReactorId } from '../data/types'
import { accentStyle } from './accent'
import { ChoiceSwitch } from './ChoiceSwitch'

interface VariantSwitchProps {
  readonly label: string
  readonly variants: readonly ReactorId[]
  readonly value: ReactorId
  readonly onChange: (id: ReactorId) => void
}

/** Picks one of the reactors that share a page. Each one shows in its own coolant colour. */
export function VariantSwitch({ label, variants, value, onChange }: VariantSwitchProps) {
  const choices = variants.map((id) => {
    const { shortName, coolant } = getReactorMeta(id)
    return { value: id, label: shortName, style: accentStyle(coolant) }
  })
  return <ChoiceSwitch label={label} choices={choices} value={value} onChange={onChange} />
}
