import type { ReactNode } from 'react'
import { useState } from 'react'
import { pwr } from '../../data/reactors/pwr'
import { COOLANT_THEMES, heatColour } from '../../data/theme'
import type { CoolantId, ReactorId } from '../../data/types'
import { accentStyle } from '../../ui/accent'
import { ActionButton } from '../../ui/ActionButton'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/Panel'
import { Readout } from '../../ui/Readout'
import { ScramButton } from '../../ui/ScramButton'
import { Slider } from '../../ui/Slider'
import type { StatusLevel } from '../../ui/status'
import { limitsOf } from '../../ui/status'
import { StatusBanner } from '../../ui/StatusBanner'
import { COOLANT_NAMES, STATUS } from '../../ui/text'
import { usePageTitle } from '../../ui/usePageTitle'
import { VariantSwitch } from '../../ui/VariantSwitch'
import { LiveSample } from './LiveSample'
import styles from './UiKitPage.module.css'
import {
  EXAMPLE_LIMITS,
  READOUT_STATES,
  SAMPLE_ACTIONS,
  SEA_STATE,
  SLIDER_STATES,
  UI_KIT,
} from './uiKitText'

const powerMessages = pwr.controls.limitMessages.power!
const STATUS_EXAMPLES: Readonly<Record<StatusLevel, string>> = {
  normal: STATUS.normal,
  amber: powerMessages.amber,
  red: powerMessages.red,
  scram: powerMessages.scram!,
  unknown: STATUS.missing,
}

/** Every component in every state. */
export function UiKitPage() {
  usePageTitle(UI_KIT.title)
  return (
    <div className={styles.page} style={accentStyle('light-water')}>
      <header className={styles.intro}>
        <h1>{UI_KIT.title}</h1>
        <p>{UI_KIT.intro}</p>
      </header>
      <LiveSample />
      <Section title={UI_KIT.readouts}>
        {(['row', 'large'] as const).map((size) => (
          <Panel key={size} title={size === 'row' ? UI_KIT.rows : UI_KIT.large}>
            <div className={size === 'large' ? styles.largeReadouts : undefined}>
              {READOUT_STATES.map(({ definition, value }) => (
                <Readout
                  key={definition.label}
                  definition={definition}
                  getValue={() => value}
                  limits={limitsOf(EXAMPLE_LIMITS, definition.id)}
                  size={size}
                />
              ))}
            </div>
          </Panel>
        ))}
      </Section>
      <Section title={UI_KIT.banners}>
        {(Object.keys(STATUS_EXAMPLES) as StatusLevel[]).map((level) => (
          <StatusBanner key={level} status={{ level, message: STATUS_EXAMPLES[level] }} />
        ))}
      </Section>
      <Section title={UI_KIT.sliders}>
        <SliderStates />
      </Section>
      <Section title={UI_KIT.buttons}>
        <ButtonStates />
      </Section>
      <Section title={UI_KIT.colours}>
        <Colours />
      </Section>
      <Section title={UI_KIT.type}>
        <div className={styles.type}>
          <p className={styles.type2xl}>{UI_KIT.heading}</p>
          <p className={styles.typeXl}>{UI_KIT.heading}</p>
          <p className={styles.typeLg}>{UI_KIT.heading}</p>
          <p>{UI_KIT.body}</p>
          <p className={styles.typeSm}>{UI_KIT.body}</p>
          <p className={styles.typeXs}>{UI_KIT.body}</p>
          <p className={styles.typeMono}>{UI_KIT.mono}</p>
        </div>
        <div className={styles.behind}>
          <p aria-hidden="true">{UI_KIT.glassBehind}</p>
          <Panel title={UI_KIT.glass}>
            <p>{UI_KIT.glassText}</p>
          </Panel>
        </div>
      </Section>
    </div>
  )
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <div className={styles.grid}>{children}</div>
    </section>
  )
}

function SliderStates() {
  const [values, setValues] = useState(() => SLIDER_STATES.map(({ start }) => start))
  const [seaState, setSeaState] = useState(SEA_STATE.default)
  return (
    <>
      {SLIDER_STATES.map(({ control, actual, disabled }, index) => (
        <Slider
          key={control.label}
          label={control.label}
          help={control.help}
          unit={control.unit}
          min={control.min}
          max={control.max}
          step={control.step}
          defaultValue={control.default}
          value={values[index]!}
          onChange={(value) => setValues(values.with(index, value))}
          getActual={() => actual}
          disabled={disabled}
        />
      ))}
      <Slider
        label={SEA_STATE.label}
        help={SEA_STATE.help}
        min={SEA_STATE.min}
        max={SEA_STATE.max}
        step={SEA_STATE.step}
        defaultValue={SEA_STATE.default}
        value={seaState}
        onChange={setSeaState}
      />
    </>
  )
}

function ButtonStates() {
  const [on, setOn] = useState<Readonly<Record<string, boolean>>>({})
  const [variant, setVariant] = useState<ReactorId>('floating-pwr')
  const nothing = () => {}
  return (
    <>
      {[false, true].flatMap((start) =>
        SAMPLE_ACTIONS.map((control) => {
          const key = `${control.action}-${start}`
          return (
            <ActionButton
              key={key}
              control={control}
              active={on[key] ?? start}
              onChange={(active) => setOn({ ...on, [key]: active })}
            />
          )
        }),
      )}
      <div className={styles.stack}>
        <Button onClick={nothing}>{UI_KIT.button}</Button>
        <Button disabled onClick={nothing}>
          {UI_KIT.buttonOff}
        </Button>
        <p className={styles.note}>{UI_KIT.variants}</p>
        <VariantSwitch
          label={UI_KIT.variants}
          variants={['floating-pwr', 'floating-lfr']}
          value={variant}
          onChange={setVariant}
        />
      </div>
      <div className={styles.stack}>
        <p className={styles.note}>{UI_KIT.scramReady}</p>
        <ScramButton active={false} onScram={nothing} />
        <p className={styles.note}>{UI_KIT.scramDone}</p>
        <ScramButton active onScram={nothing} />
      </div>
    </>
  )
}

function Colours() {
  return (
    <>
      <div>
        <h3>{UI_KIT.coolants}</h3>
        <ul className={styles.swatches}>
          {(Object.keys(COOLANT_THEMES) as CoolantId[]).map((coolant) => (
            <li key={coolant} style={accentStyle(coolant)}>
              {COOLANT_NAMES[coolant]}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3>{UI_KIT.statusColours}</h3>
        <ul className={styles.swatches}>
          <li className={styles.amber}>{STATUS.level.amber}</li>
          <li className={styles.red}>{STATUS.level.red}</li>
        </ul>
        <h3 className={styles.heatTitle}>{UI_KIT.heat}</h3>
        <div aria-hidden="true" className={styles.heat}>
          {HEAT_STEPS.map((colour) => (
            <span key={colour} style={{ background: colour }} />
          ))}
        </div>
      </div>
    </>
  )
}

const HEAT_STEPS: readonly string[] = Array.from({ length: 24 }, (_, i) => {
  const rgb: [number, number, number] = [0, 0, 0]
  heatColour(i / 23, rgb)
  return `rgb(${rgb.map((channel) => Math.round(channel * 255)).join(' ')})`
})
