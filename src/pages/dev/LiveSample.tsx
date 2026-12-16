import { useRef, useState, useSyncExternalStore } from 'react'
import { pwr } from '../../data/reactors/pwr'
import type { ReadoutId } from '../../data/types'
import { Button } from '../../ui/Button'
import { ControlSlider } from '../../ui/ControlSlider'
import { Panel } from '../../ui/Panel'
import { Readout } from '../../ui/Readout'
import { ScramButton } from '../../ui/ScramButton'
import { SidePanel } from '../../ui/SidePanel'
import { limitsOf } from '../../ui/status'
import { StatusBanner } from '../../ui/StatusBanner'
import { REACTOR_PAGE } from '../../ui/text'
import { subscribeToTicker, useTicker } from '../../ui/ticker'
import { Toggle } from '../../ui/Toggle'
import { TrendReadout } from '../../ui/TrendReadout'
import { type SampleSignal, createSampleSignal } from './sampleSignal'
import styles from './UiKitPage.module.css'
import { UI_KIT } from './uiKitText'

const { controls, physics } = pwr
const SLIDERS = controls.controls.filter((control) => control.kind === 'slider')
/** Six charts, as many as a full reactor page may have. */
const TREND_IDS: readonly ReadoutId[] = [
  'thermalPower',
  'fuelCentrelineTemperature',
  'coolantOutletTemperature',
  'boilingMargin',
  'reactivity',
  'electricalPower',
]
const TRENDS = controls.readouts.filter(({ id }) => TREND_IDS.includes(id))

const checkTenTimesASecond = (onChange: () => void) => subscribeToTicker(onChange, 100)

/** The components working together on a made-up signal. */
export function LiveSample() {
  const [signal] = useState(() => createSampleSignal(pwr))
  useSampleClock(signal)

  return (
    <section>
      <h2 className={styles.sectionTitle}>{UI_KIT.panel}</h2>
      <p className={styles.sample}>{UI_KIT.sample}</p>
      <div className={styles.live}>
        <div>
          <p className={styles.note}>{UI_KIT.panelNote}</p>
          <div className={styles.frame}>
            <SamplePanel signal={signal} />
          </div>
        </div>
        <div>
          <h3>{UI_KIT.trends}</h3>
          <SpeedSwitches signal={signal} />
          <div className={styles.trends}>
            {TRENDS.map((definition) => (
              <Panel key={definition.id}>
                <TrendReadout
                  definition={definition}
                  getValue={() => signal.readout(definition.id)}
                  getTimeS={signal.timeS}
                  getRun={signal.run}
                  limits={limitsOf(physics.limits, definition.id)}
                />
              </Panel>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Steps of at most 0.1 s, so coming back to a hidden tab does not cause a jump. */
function useSampleClock(signal: SampleSignal) {
  const lastMs = useRef<number>(null)
  useTicker(() => {
    const nowMs = performance.now()
    signal.step(Math.min(0.1, (nowMs - (lastMs.current ?? nowMs)) / 1000))
    lastMs.current = nowMs
  })
}

function SamplePanel({ signal }: { readonly signal: SampleSignal }) {
  const [inputs, setInputs] = useState(physics.referenceInputs)
  const [sheetOpen, setSheetOpen] = useState(false)
  const status = useSyncExternalStore(checkTenTimesASecond, signal.status)

  return (
    <SidePanel
      title={REACTOR_PAGE.controls}
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      action={<ScramButton active={status.level === 'scram'} onScram={signal.scram} />}
    >
      <div className={styles.panelBody}>
        <StatusBanner status={status} />
        <div>
          {controls.readouts.map((definition) => (
            <Readout
              key={definition.id}
              definition={definition}
              getValue={() => signal.readout(definition.id)}
              limits={limitsOf(physics.limits, definition.id)}
            />
          ))}
        </div>
        {SLIDERS.map((control) => (
          <ControlSlider
            key={control.input}
            control={control}
            value={inputs[control.input]!}
            onChange={(value) => {
              signal.setInput(control.input, value)
              setInputs({ ...inputs, [control.input]: value })
            }}
            getActual={() => signal.actual(control.input)}
          />
        ))}
        <Button
          onClick={() => {
            signal.reset()
            setInputs(physics.referenceInputs)
          }}
        >
          {UI_KIT.reset}
        </Button>
      </div>
    </SidePanel>
  )
}

const SPEEDS = [
  { label: UI_KIT.fast, speed: 10 },
  { label: UI_KIT.fastest, speed: 60 },
] as const

function SpeedSwitches({ signal }: { readonly signal: SampleSignal }) {
  const [running, setRunning] = useState(true)
  const [speed, setSpeed] = useState(1)
  const change = (nextRunning: boolean, nextSpeed: number) => {
    setRunning(nextRunning)
    setSpeed(nextSpeed)
    signal.setSpeed(nextRunning ? nextSpeed : 0)
  }
  return (
    <div className={styles.switches}>
      <Toggle label={UI_KIT.run} on={running} onChange={(on) => change(on, speed)} />
      {SPEEDS.map((option) => (
        <Toggle
          key={option.speed}
          label={option.label}
          on={speed === option.speed}
          onChange={(on) => change(running, on ? option.speed : 1)}
        />
      ))}
    </div>
  )
}
