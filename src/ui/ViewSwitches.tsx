import type { ViewSettings } from '../store/simulation'
import { VIEW } from './text'
import { Toggle } from './Toggle'
import styles from './ViewSwitches.module.css'

const SWITCHES: readonly {
  readonly setting: keyof ViewSettings
  readonly label: string
  readonly help: string
}[] = [
  { setting: 'showLabels', label: VIEW.labels, help: VIEW.labelsHelp },
  { setting: 'lowGraphics', label: VIEW.lowGraphics, help: VIEW.lowGraphicsHelp },
]

interface ViewSwitchesProps {
  readonly view: ViewSettings
  /** Gives only the setting that changed. */
  readonly onChange: (change: Partial<ViewSettings>) => void
}

/** The switches for how the page draws the reactor: labels and low graphics. */
export function ViewSwitches({ view, onChange }: ViewSwitchesProps) {
  return (
    <section aria-label={VIEW.title} className={styles.view}>
      {SWITCHES.map(({ setting, label, help }) => (
        <Toggle
          key={setting}
          label={label}
          help={help}
          on={view[setting]}
          onChange={(on) => onChange({ [setting]: on })}
        />
      ))}
    </section>
  )
}
