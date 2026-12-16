import type { SliderControl } from '../data/types'
import { toDisplay, toEngine } from '../data/units'
import { toSliderValue } from './format'
import { Slider } from './Slider'

interface ControlSliderProps {
  readonly control: SliderControl
  /** In engine units. */
  readonly value: number
  /** Gives the new value in engine units. */
  readonly onChange: (value: number) => void
  /** The value the engine has reached, in engine units. Called often. */
  readonly getActual?: () => number | undefined
  readonly disabled?: boolean
}

/** A slider for an engine input. The user sees display units, and the engine gets its own. */
export function ControlSlider({
  control,
  value,
  onChange,
  getActual,
  disabled,
}: ControlSliderProps) {
  const { label, help, unit, min, max, step } = control
  return (
    <Slider
      label={label}
      help={help}
      unit={unit}
      min={min}
      max={max}
      step={step}
      defaultValue={control.default}
      value={toSliderValue(value, control)}
      onChange={(next) => onChange(toEngine(next, unit))}
      getActual={() => {
        const actual = getActual?.()
        return actual === undefined ? undefined : toDisplay(actual, unit)
      }}
      disabled={disabled}
    />
  )
}
