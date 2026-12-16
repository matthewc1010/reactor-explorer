import type { ReactorData } from './types'
import { toEngine } from './units'

const EM_DASH = String.fromCharCode(0x2014)

function findRepeats(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index)
}

/** Every string inside a value, however deep. */
function collectText(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectText)
  return []
}

/** Every `sourceIds` list inside a value, however deep. */
function collectSourceIds(value: unknown): string[] {
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) =>
    key === 'sourceIds' && Array.isArray(child) ? child.map(String) : collectSourceIds(child),
  )
}

function checkPhysics({ physics }: ReactorData): string[] {
  const { kinetics, rods, feedback, thermal, power } = physics
  const problems: string[] = []
  const require = (ok: boolean, message: string) => {
    if (!ok) problems.push(`physics: ${message}`)
  }

  require([...kinetics.beta, ...kinetics.lambdaPerS].every(
    (x) => x > 0,
  ), 'beta and lambda must be above 0')
  require(kinetics.promptGenerationTimeS > 0, 'prompt generation time must be above 0')
  require(rods.worthPcm > 0 && rods.shutdownWorthPcm >= 0, 'rod worths are positive numbers')
  require(rods.scramTimeS > 0, 'SCRAM time must be above 0')
  require(feedback.fuelPcmPerK < 0, 'fuel temperature feedback must be negative')
  require(feedback.moderatorPcmPerK === undefined ||
    thermal.moderator !== undefined, 'moderator feedback needs thermal.moderator')
  require(feedback.voidPcmPerPercent === undefined ||
    thermal.boiling !== undefined, 'void feedback needs thermal.boiling')
  require(thermal.ratedPowerW > 0, 'rated power must be above 0')
  // A boiling core can leave at the same temperature that it enters.
  require(thermal.boiling
    ? thermal.outletTemperatureK >= thermal.inletTemperatureK
    : thermal.outletTemperatureK >
        thermal.inletTemperatureK, 'the outlet must be hotter than the inlet')
  const averageCoolantK = (thermal.inletTemperatureK + thermal.outletTemperatureK) / 2
  require(thermal.fuelTemperatureK > averageCoolantK, 'the fuel must be hotter than the coolant')
  require(thermal.sinkTemperatureK <
    averageCoolantK, 'the heat sink must be cooler than the coolant')
  require(thermal.centrelineFactor > 1, 'the centreline factor must be above 1')
  require(thermal.flow.mode === 'natural' ||
    (thermal.flow.pumpTimeConstantS ?? 0) > 0, 'pumped flow needs a pump time constant')
  for (const [name, value] of [
    ['carnotFraction', power.carnotFraction],
    ['maxEfficiency', power.maxEfficiency],
  ] as const) {
    require(value > 0 && value < 1, `${name} must be between 0 and 1`)
  }
  for (const id of Object.keys(feedback.linearPcm ?? {})) {
    require(id in physics.referenceInputs, `linear feedback on "${id}" needs a reference input`)
  }
  return problems
}

function checkLimits({ physics, controls }: ReactorData): string[] {
  const problems: string[] = []
  const readoutIds = controls.readouts.map((readout) => readout.id)

  for (const limit of physics.limits) {
    const levels = [limit.amber, limit.red, ...(limit.scram === undefined ? [] : [limit.scram])]
    const inOrder = levels.every((level, i) => {
      const previous = levels[i - 1]
      if (previous === undefined) return true
      return limit.direction === 'above' ? level > previous : level < previous
    })
    if (!inOrder) problems.push(`limit "${limit.id}": amber, red and scram are not in order`)
    if (!readoutIds.includes(limit.readout)) {
      problems.push(`limit "${limit.id}": readout "${limit.readout}" is not shown to the user`)
    }
    const messages = controls.limitMessages[limit.id]
    if (!messages) problems.push(`limit "${limit.id}": no message`)
    else if (limit.scram !== undefined && !messages.scram) {
      problems.push(`limit "${limit.id}": no SCRAM message`)
    }
  }
  return problems
}

function checkControls({ physics, controls }: ReactorData): string[] {
  const problems: string[] = []
  const setInputs = new Set<string>()

  for (const control of controls.controls) {
    if (control.kind === 'action') continue
    const { label, min, max, step, default: start } = control
    if (!(min < max) || start < min || start > max) {
      problems.push(`control "${label}": the default must be between min and max`)
    }
    const stepsToDefault = (start - min) / step
    if (!(step > 0) || Math.abs(stepsToDefault - Math.round(stepsToDefault)) > 1e-6) {
      problems.push(`control "${label}": the default is not on a step`)
    }
    if (control.kind === 'visual') continue

    if (setInputs.has(control.input)) problems.push(`control "${label}": input is already in use`)
    setInputs.add(control.input)
    const reference = physics.referenceInputs[control.input]
    if (reference === undefined) {
      problems.push(`control "${label}": no reference input "${control.input}"`)
    } else if (
      Math.abs(toEngine(start, control.unit) - reference) >
      1e-6 * Math.max(1, Math.abs(reference))
    ) {
      problems.push(`control "${label}": the default does not match the physics reference point`)
    }
  }
  for (const id of findRepeats(controls.readouts.map((readout) => readout.id))) {
    problems.push(`readout "${id}" is listed twice`)
  }
  return problems
}

function checkContent({ content }: ReactorData): string[] {
  const problems: string[] = []
  const componentIds = content.components.map((component) => component.id)
  const sourceIds = content.sources.map((source) => source.id)

  for (const id of findRepeats(componentIds)) problems.push(`component "${id}" is listed twice`)
  for (const id of findRepeats(sourceIds)) problems.push(`source "${id}" is listed twice`)
  for (const step of content.howItWorks) {
    if (!componentIds.includes(step.componentId)) {
      problems.push(`step "${step.title}": no component "${step.componentId}"`)
    }
  }
  const usedSourceIds = collectSourceIds(content)
  for (const id of new Set(usedSourceIds)) {
    if (!sourceIds.includes(id)) problems.push(`no source "${id}"`)
  }
  for (const id of sourceIds) {
    if (!usedSourceIds.includes(id)) problems.push(`source "${id}" is not used`)
  }
  for (const source of content.sources) {
    if (!source.url.startsWith('https://'))
      problems.push(`source "${source.id}": use an https link`)
  }
  return problems
}

/** Find mistakes the type checker cannot see. Returns an empty list when the data is good. */
export function validateReactor(data: ReactorData): string[] {
  const text = collectText([data.meta, data.controls, data.content])
  return [
    ...checkPhysics(data),
    ...checkLimits(data),
    ...checkControls(data),
    ...checkContent(data),
    ...text.filter((line) => line.includes(EM_DASH)).map((line) => `em dash in "${line}"`),
  ]
}
