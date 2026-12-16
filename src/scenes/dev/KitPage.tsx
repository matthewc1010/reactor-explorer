import { useCallback, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { RenderStats, Stage, useReducedMotion, type Subject, type View } from '../shared'
import { EXAMPLES, extent, type ExampleId, type KitExample } from './examples'
import styles from './KitPage.module.css'
import { LoopPipes, PipeRack, PumpAlone, TurbineAlone } from './KitMachines'
import { KitParts, type PartId } from './KitParts'
import { LOOP_EXAMPLE, LOOP_SUBJECT, PUMP_SUBJECT, RACK_SUBJECT, TURBINE_SUBJECT } from './machines'

/** Machines on their own, which do not depend on the example. They face the front. */
const MACHINES = {
  pipes: { name: 'Pipes with flow', subject: RACK_SUBJECT, Show: PipeRack },
  pump: { name: 'Pump', subject: PUMP_SUBJECT, Show: PumpAlone },
  turbine: { name: 'Turbine', subject: TURBINE_SUBJECT, Show: TurbineAlone },
} as const
type MachineId = keyof typeof MACHINES
const isMachine = (id: string): id is MachineId => Object.hasOwn(MACHINES, id)

type ShownId = PartId | MachineId | 'loop'
const PARTS: Record<ShownId, string> = {
  all: 'Whole reactor example',
  vessel: 'Vessel cutaway',
  fuel: 'Fuel assemblies',
  rods: 'Control rods',
  pipes: MACHINES.pipes.name,
  pump: MACHINES.pump.name,
  turbine: MACHINES.turbine.name,
  loop: 'Example loop',
}

const VIEWS = {
  front: { name: 'Front', azimuth: 0.12, elevation: 0.2, zoom: 1 },
  left: { name: 'Left side', azimuth: -0.85, elevation: 0.12, zoom: 1 },
  right: { name: 'Right side', azimuth: 0.95, elevation: 0.3, zoom: 1 },
  above: { name: 'From above', azimuth: 0.2, elevation: 0.95, zoom: 1.15 },
  back: { name: 'Back', azimuth: Math.PI * 0.9, elevation: 0.2, zoom: 1 },
  close: { name: 'Close to the core', azimuth: 0.3, elevation: 0.16, zoom: 3 },
} as const
type ViewId = keyof typeof VIEWS

const oneOf = <T extends string>(
  options: Record<T, unknown>,
  value: string | null,
  otherwise: T,
): T => (value !== null && Object.hasOwn(options, value) ? (value as T) : otherwise)

function subjectFor(example: KitExample, part: ShownId): Subject {
  if (isMachine(part)) return MACHINES[part].subject
  if (part === 'loop') return LOOP_SUBJECT
  const { low, high } = extent(example)
  const outer = (example.vessel.innerRadius + example.vessel.wall) * 2
  if (part === 'fuel') {
    const height = example.fuel.height + 1
    return {
      centre: [0, example.fuelY + example.fuel.height / 2, 0],
      width: example.coreRadius * 2,
      height,
    }
  }
  if (part === 'rods') {
    const height = example.rod.length + example.rod.shaft + example.fuel.height
    const up = example.rodsFrom === 'top' ? 1 : -1
    const start = example.rodsFrom === 'top' ? example.fuelY : example.fuelY + example.fuel.height
    return { centre: [0, start + (up * height) / 2, 0], width: example.coreRadius * 2, height }
  }
  if (part === 'vessel') {
    const top = example.vessel.height + (example.vessel.top?.shape === 'dome' ? 2.2 : 0.8)
    return { centre: [0, (low + top) / 2, 0], width: outer + 1, height: top - low }
  }
  return { centre: [0, (low + high) / 2, 0], width: outer + 1, height: high - low }
}

/** Shows each shared 3D part on its own, for checking. The address can set the first choices. */
export function KitPage() {
  const [params] = useSearchParams()
  const [part, setPart] = useState<ShownId>(() => oneOf(PARTS, params.get('part'), 'all'))
  const [exampleId, setExampleId] = useState<ExampleId>(() =>
    oneOf(EXAMPLES, params.get('example'), 'pressurised'),
  )
  const [viewId, setViewId] = useState<ViewId>(() => oneOf(VIEWS, params.get('view'), 'front'))
  const [lowGraphics, setLowGraphics] = useState(params.get('low') === '1')
  const systemReducedMotion = useReducedMotion()
  const [reducedMotion, setReducedMotion] = useState(
    systemReducedMotion || params.get('still') === '1',
  )

  const start = (name: string, otherwise: number) => Number(params.get(name) ?? otherwise)
  const power = useRef(start('power', 100))
  const temperature = useRef(start('temperature', 78))
  const withdrawal = useRef(start('rods', 70))
  const flow = useRef(start('flow', 100))
  const steam = useRef(start('steam', 100))
  const getPower = useCallback(() => power.current / 100, [])
  const getTemperature = useCallback(() => temperature.current / 100, [])
  const getWithdrawal = useCallback(() => withdrawal.current / 100, [])
  const getFlow = useCallback(() => flow.current / 100, [])
  const getSteam = useCallback(() => steam.current / 100, [])

  const stats = useRef<HTMLOutputElement>(null)
  const onSample = useCallback((drawCalls: number, triangles: number) => {
    const element = stats.current
    if (!element) return
    element.dataset.drawCalls = String(drawCalls)
    element.dataset.triangles = String(triangles)
    element.textContent = `${drawCalls} draw calls, ${triangles.toLocaleString('en')} triangles`
  }, [])

  const example: KitExample = part === 'loop' ? LOOP_EXAMPLE : EXAMPLES[exampleId]
  const facing = isMachine(part) ? 0 : example.cut.centre
  const Machine = isMachine(part) ? MACHINES[part].Show : null
  const subject = useMemo(() => subjectFor(example, part), [example, part])
  const view = useMemo((): View => {
    const { azimuth, elevation, zoom } = VIEWS[viewId]
    const isClose = viewId === 'close' && !isMachine(part)
    const aim = example.fuelY + example.fuel.height * 0.55 - subject.centre[1]
    return {
      azimuth: facing + azimuth,
      elevation,
      zoom: viewId === 'close' && part !== 'all' ? 2 : zoom,
      offset: isClose ? [0, aim, 0] : [0, 0, 0],
    }
  }, [viewId, example, part, subject, facing])

  return (
    <div className={styles.page}>
      <div className={styles.canvas}>
        <Stage
          label={`${PARTS[part]}: ${example.name}`}
          subject={subject}
          view={view}
          facing={facing}
          lowGraphics={lowGraphics}
          reducedMotion={reducedMotion}
          floorY={
            subject.centre[1] -
            subject.height / 2 -
            (example.vessel.skirt || part === 'turbine' ? 0 : 0.25)
          }
        >
          {Machine && (
            <Machine getFlow={getFlow} getSteam={getSteam} getTemperature={getTemperature} />
          )}
          {part === 'loop' && (
            <LoopPipes getFlow={getFlow} getSteam={getSteam} getTemperature={getTemperature} />
          )}
          {!isMachine(part) && (
            <KitParts
              key={part === 'loop' ? 'loop' : exampleId}
              example={example}
              part={part === 'loop' ? 'all' : part}
              getPower={getPower}
              getTemperature={getTemperature}
              getWithdrawal={getWithdrawal}
            />
          )}
          <RenderStats onSample={onSample} />
        </Stage>
      </div>
      <form className={styles.panel}>
        <h1>3D kit</h1>
        <Choice label="Part" options={PARTS} value={part} onChange={setPart} />
        <Choice
          label="Example"
          options={mapNames(EXAMPLES)}
          value={exampleId}
          onChange={setExampleId}
        />
        <Choice label="View" options={mapNames(VIEWS)} value={viewId} onChange={setViewId} />
        <Slider label="Power (%)" value={power} max={120} />
        <Slider label="Temperature (heat scale, %)" value={temperature} max={100} />
        <Slider label="Rods out (%)" value={withdrawal} max={100} />
        <Slider label="Coolant flow (%)" value={flow} max={120} />
        <Slider label="Steam to the turbine (%)" value={steam} max={120} />
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={lowGraphics}
            onChange={(event) => setLowGraphics(event.target.checked)}
          />
          Low graphics
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(event) => setReducedMotion(event.target.checked)}
          />
          Reduced motion
        </label>
        <output ref={stats} data-testid="render-stats" />
      </form>
      <section className={styles.below}>
        <h2>Below the canvas</h2>
        <p>This space is here to check that the page scrolls past the canvas.</p>
      </section>
    </div>
  )
}

function mapNames<T extends string>(options: Record<T, { name: string }>): Record<T, string> {
  return Object.fromEntries(
    Object.entries<{ name: string }>(options).map(([id, { name }]) => [id, name]),
  ) as Record<T, string>
}

interface ChoiceProps<T extends string> {
  readonly label: string
  readonly options: Record<T, string>
  readonly value: T
  readonly onChange: (value: T) => void
}

function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {Object.entries<string>(options).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

interface SliderProps {
  readonly label: string
  readonly value: React.RefObject<number>
  readonly max: number
}

/** Writes to a ref, so moving it does not draw the page again. The scene reads the ref each frame. */
function Slider({ label, value, max }: SliderProps) {
  const [shown, setShown] = useState(() => value.current)
  return (
    <label>
      {label}
      <input
        type="range"
        min={0}
        max={max}
        value={shown}
        onChange={(event) => {
          const next = Number(event.target.value)
          setShown(next)
          // eslint-disable-next-line react-hooks/immutability -- the ref is made to be written here
          value.current = next
        }}
      />
    </label>
  )
}
