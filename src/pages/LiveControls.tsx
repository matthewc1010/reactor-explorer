import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { EngineSnapshot, ReactorData, ReadoutId, SliderControl } from '../data/types'
import { toEngine } from '../data/units'
import { SPEEDS, useSimulation } from '../store/simulation'
import { Button } from '../ui/Button'
import { ChoiceSwitch } from '../ui/ChoiceSwitch'
import { ControlSlider } from '../ui/ControlSlider'
import { dollarPcm, formatClock, formatDollars } from '../ui/format'
import { Readout } from '../ui/Readout'
import { ScramButton } from '../ui/ScramButton'
import { type Status, trackPlantStatus } from '../ui/status'
import { StatusBanner } from '../ui/StatusBanner'
import { StatusIcon } from '../ui/StatusIcon'
import { AFTER_SCRAM, SIMULATION } from '../ui/text'
import { subscribeToTicker, useTicker } from '../ui/ticker'
import { TrendReadout } from '../ui/TrendReadout'
import { ViewSwitches } from '../ui/ViewSwitches'
import styles from './LiveControls.module.css'
import { actualInput } from './liveValues'
import { planReadouts, type ShownReadout } from './readoutPlan'

/** The status banner checks ten times a second. */
const STATUS_MS = 100
const CLOCK_MS = 250
/** Before the first snapshot. Every limit is then missing, so the banner says that nothing is known. */
const NO_SNAPSHOT: Pick<EngineSnapshot, 'scram' | 'readouts'> = { scram: null, readouts: {} }

const SPEED_CHOICES = SPEEDS.map((speed) => ({ value: speed, ...SIMULATION.speeds[speed] }))

// Fast values are read with `getState()` from the shared loop, so they never render React.
const simulation = () => useSimulation.getState()
const readoutOf = (id: ReadoutId) => simulation().snapshot?.readouts[id]
const timeS = () => simulation().snapshot?.timeS ?? 0
const run = () => simulation().run

/** The SCRAM button for the header of the control panel. */
export function LiveScramButton() {
  const shutDown = useSimulation((state) => state.snapshot?.scram != null)
  return <ScramButton active={shutDown} onScram={() => simulation().scram()} />
}

/**
 * Every control and reading of one running reactor. Give it `key={reactor id}`, so that a change of
 * reactor also starts its warnings afresh.
 */
export function LiveControls({ data }: { readonly data: ReactorData }) {
  const sliders = data.controls.controls.filter((control) => control.kind === 'slider')

  return (
    <div className={styles.live}>
      <LiveStatus data={data} />
      <SimulationBar />
      <section aria-label={SIMULATION.controls} className={styles.sliders}>
        {sliders.map((control) => (
          <LiveSlider key={control.input} control={control} />
        ))}
      </section>
      <LiveReadouts data={data} />
      <LiveViewSwitches />
    </div>
  )
}

/**
 * Every reading, with a trend chart for the ones that have one. Each value writes itself to the page
 * from the shared loop, so this renders again only when the reactor shuts down or starts again: decay
 * heat then moves to the top, with the time since the shutdown.
 */
function LiveReadouts({ data }: { readonly data: ReactorData }) {
  // The definitions must stay the same objects, because each readout keeps its warnings with them.
  const plan = useMemo(() => planReadouts(data, readoutOf), [data])
  const scramAtS = useSimulation((state) => state.snapshot?.scram?.atTimeS ?? null)
  const afterScram = scramAtS !== null ? plan.decayHeat : undefined
  const rows = afterScram ? plan.rows.filter((row) => row !== afterScram) : plan.rows
  const pcmPerDollar = dollarPcm(data.physics.kinetics.beta)

  return (
    <section aria-label={SIMULATION.readouts} className={styles.readouts}>
      {afterScram && scramAtS !== null && <AfterScram readout={afterScram} scramAtS={scramAtS} />}
      {plan.trends.map((shown) => (
        <TrendReadout
          key={shown.key}
          definition={shown.definition}
          getValue={shown.getValue}
          getTimeS={timeS}
          getRun={run}
          limits={shown.limits}
        />
      ))}
      <div>
        {rows.map((shown) => (
          <Readout
            key={shown.key}
            definition={shown.definition}
            getValue={shown.getValue}
            limits={shown.limits}
            alternate={
              shown.definition.id === 'reactivity' && !shown.derived
                ? (value) => formatDollars(value, pcmPerDollar)
                : undefined
            }
          />
        ))}
      </div>
    </section>
  )
}

/** Decay heat and its trend from the moment of a SCRAM, with the time since. */
function AfterScram({
  readout,
  scramAtS,
}: {
  readonly readout: ShownReadout
  readonly scramAtS: number
}) {
  const titleId = useId()
  const sinceRef = useRef<HTMLSpanElement>(null)
  useTicker(() => {
    const since = sinceRef.current
    const text = formatClock(timeS() - scramAtS)
    if (since && since.textContent !== text) since.textContent = text
  }, CLOCK_MS)

  return (
    <section aria-labelledby={titleId} className={styles.afterScram}>
      <h3 id={titleId} className={styles.afterTitle}>
        <StatusIcon level="scram" />
        {AFTER_SCRAM.title}
      </h3>
      <p className={styles.afterText}>{AFTER_SCRAM.text}</p>
      <p className={styles.clock}>
        <span className={styles.clockLabel}>{AFTER_SCRAM.since}</span>
        <span ref={sinceRef} className={styles.clockValue} />
      </p>
      <TrendReadout
        definition={readout.definition}
        getValue={readout.getValue}
        getTimeS={timeS}
        getRun={run}
        limits={readout.limits}
      />
    </section>
  )
}

/** Writes the store's view settings, which the 3D scene reads. Exported for its tests. */
export function LiveViewSwitches() {
  const showLabels = useSimulation((state) => state.view.showLabels)
  const lowGraphics = useSimulation((state) => state.view.lowGraphics)
  return (
    <ViewSwitches
      view={{ showLabels, lowGraphics }}
      onChange={(change) => simulation().setView(change)}
    />
  )
}

function LiveStatus({ data }: { readonly data: ReactorData }) {
  const [source] = useState(() => createStatusSource(data))
  const status = useSyncExternalStore(source.subscribe, source.get, source.get)
  return <StatusBanner status={status} />
}

/**
 * The plant status, worked out ten times a second from the latest snapshot. A new run (a reset) starts
 * every warning afresh, so none is left over from before it.
 */
function createStatusSource({ physics, controls }: ReactorData) {
  let trackedRun = run()
  let track = trackPlantStatus(physics.limits, controls.limitMessages)
  const read = () => {
    if (run() !== trackedRun) {
      trackedRun = run()
      track = trackPlantStatus(physics.limits, controls.limitMessages)
    }
    return track(simulation().snapshot ?? NO_SNAPSHOT, performance.now())
  }
  const source = { current: read() }
  return {
    get: (): Status => source.current,
    subscribe: (onChange: () => void) =>
      subscribeToTicker(() => {
        const next = read()
        if (next === source.current) return
        source.current = next
        onChange()
      }, STATUS_MS),
  }
}

function LiveSlider({ control }: { readonly control: SliderControl }) {
  const { input, unit } = control
  const target = useSimulation((state) => state.targets[input])
  return (
    <ControlSlider
      control={control}
      value={target ?? toEngine(control.default, unit)}
      onChange={(value) => simulation().setTarget(input, value)}
      getActual={() => actualInput(simulation().snapshot, input)}
    />
  )
}

/** Speed, simulated time and reset. */
function SimulationBar() {
  const speed = useSimulation((state) => state.speed)
  const helpId = useId()
  const clockRef = useRef<HTMLSpanElement>(null)

  useTicker(() => {
    const clock = clockRef.current
    const text = formatClock(timeS())
    if (clock && clock.textContent !== text) clock.textContent = text
  }, CLOCK_MS)

  return (
    <div className={styles.bar}>
      <div className={styles.speed}>
        <ChoiceSwitch
          label={SIMULATION.speed}
          showLabel
          choices={SPEED_CHOICES}
          value={speed}
          onChange={(next) => simulation().setSpeed(next)}
        />
        <p className={styles.clock}>
          <span className={styles.clockLabel}>{SIMULATION.time}</span>
          <span ref={clockRef} className={styles.clockValue} />
        </p>
      </div>
      <div className={styles.reset}>
        <Button describedBy={helpId} onClick={() => simulation().reset()}>
          {SIMULATION.reset}
        </Button>
        <p id={helpId} className={styles.help}>
          {SIMULATION.resetHelp}
        </p>
      </div>
    </div>
  )
}
