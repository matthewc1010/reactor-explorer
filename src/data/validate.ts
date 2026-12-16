import type { EngineInputId, QuantityFact, ReactorData, ReactorPhysics, ReadoutId } from './types'
import { INPUT_UNITS, READOUT_UNITS, toEngine } from './units'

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

/** The path of every number inside a value that is NaN or infinite. */
function findBadNumbers(value: unknown, path = ''): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [path]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) =>
    findBadNumbers(child, path ? `${path}.${key}` : key),
  )
}

function isClose(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))
}

/** Inputs that are 1 at the reference point, because they are fractions of their rated value. */
const RATED_INPUTS: readonly EngineInputId[] = [
  'coolantFlow',
  'intermediateFlow',
  'feedwaterFlow',
  'load',
  'pebbleCirculation',
]

/** Inputs that cannot leave the range 0 to 1. */
const POSITION_INPUTS: readonly EngineInputId[] = ['rodWithdrawal', 'liquidZoneLevel']

function checkPhysics({ physics }: ReactorData): string[] {
  const { kinetics, rods, feedback, thermal, power, referenceInputs } = physics
  const { fuel, cooling, moderator, passiveCooling } = thermal
  const problems: string[] = []
  const require = (ok: boolean, message: string) => {
    if (!ok) problems.push(`physics: ${message}`)
  }
  const positive = (name: string, value: number) => require(value > 0, `${name} must be above 0`)
  const temperature = (name: string, value: number) =>
    require(value > 200 && value < 4000, `${name} is not a sensible temperature in K`)
  const fraction = (name: string, value: number) =>
    require(value > 0 && value < 1, `${name} must be between 0 and 1`)

  require([...kinetics.beta, ...kinetics.lambdaPerS].every(
    (x) => x > 0,
  ), 'beta and lambda must be above 0')
  const betaTotal = kinetics.beta.reduce((sum, beta) => sum + beta, 0)
  require(betaTotal > 0.0005 && betaTotal < 0.01, 'total beta must be a fraction, such as 0.0065')
  positive('prompt generation time', kinetics.promptGenerationTimeS)
  positive('rod worth', rods.worthPcm)
  require(rods.shutdownWorthPcm >= 0, 'shutdown rod worth is a positive number')
  positive('SCRAM time', rods.scramTimeS)
  positive('operating time', physics.operatingTimeS)

  require(feedback.fuelPcmPerK < 0, 'fuel temperature feedback must be negative')
  require(feedback.moderatorPcmPerK === undefined ||
    moderator !== undefined, 'moderator feedback needs thermal.moderator')
  require(feedback.voidPcmPerPercent === undefined ||
    (cooling.kind === 'loop' &&
      cooling.boiling !== undefined), 'void feedback needs a boiling loop')
  for (const id of Object.keys(feedback.linearPcm ?? {})) {
    require(id in referenceInputs, `linear feedback on "${id}" needs a reference input`)
  }

  require(thermal.ratedPowerW >= 1e5, 'rated power must be in W')
  temperature('sink', thermal.sinkTemperatureK)
  let coolantK: number
  if (cooling.kind === 'loop') {
    const { inletTemperatureK: inletK, outletTemperatureK: outletK, boiling, flow } = cooling
    coolantK = (inletK + outletK) / 2
    temperature('inlet', inletK)
    temperature('outlet', outletK)
    require(outletK > inletK, 'the outlet must be hotter than the inlet')
    positive('specific heat', cooling.specificHeatJPerKgK)
    positive('coolant heat capacity', cooling.coreHeatCapacityJPerK)
    positive('loop time', cooling.loopTimeS)
    positive('natural circulation height', flow.heightM)
    positive('density difference', flow.densityDifferenceKgPerM3)
    if (cooling.pressurePa !== undefined) {
      require(cooling.pressurePa >= 1e4, 'pressure must be in Pa')
    }
    if (flow.mode === 'pumped') {
      positive('pump time constant', flow.pumpTimeConstantS)
      positive('pressure loss', flow.pressureLossPa)
    } else {
      require(!('coolantFlow' in referenceInputs), 'natural circulation has no coolant flow input')
    }
    if (boiling) {
      positive('latent heat', boiling.latentHeatJPerKg)
      fraction('void fraction', boiling.voidFraction)
      fraction('exit quality', boiling.exitQuality)
      require(cooling.saturationTemperatureK !== undefined &&
        isClose(
          cooling.saturationTemperatureK,
          outletK,
        ), 'a boiling core leaves at the saturation temperature')
    } else if (cooling.saturationTemperatureK !== undefined) {
      require(cooling.saturationTemperatureK > outletK, 'the outlet is already boiling')
    }
    if (cooling.freezingTemperatureK !== undefined) {
      require(cooling.freezingTemperatureK < inletK, 'the inlet is already frozen')
    }
  } else {
    coolantK = cooling.temperatureK
    temperature('heat pipe', coolantK)
    positive('heat pipe count', cooling.count)
    positive('heat pipe heat capacity', cooling.heatCapacityJPerK)
    require(cooling.count * cooling.maxPowerPerPipeW >=
      thermal.ratedPowerW, 'the heat pipes cannot carry rated power')
  }
  require(thermal.sinkTemperatureK < coolantK, 'the heat sink must be cooler than the coolant')

  if (fuel.kind === 'solid') {
    temperature('fuel', fuel.temperatureK)
    require(fuel.temperatureK > coolantK, 'the fuel must be hotter than the coolant')
    positive('fuel heat capacity', fuel.heatCapacityJPerK)
    require(fuel.centrelineFactor > 1, 'the centreline factor must be above 1')
  } else {
    positive('core transit time', fuel.coreTransitTimeS)
    require(cooling.kind === 'loop', 'liquid fuel needs a loop')
  }
  if (moderator) {
    temperature('moderator', moderator.temperatureK)
    positive('moderator heat capacity', moderator.heatCapacityJPerK)
    fraction('moderator heat fraction', moderator.heatFraction)
    require(moderator.cooledBy === 'own-circuit' ||
      moderator.temperatureK > coolantK, 'a moderator cooled by the coolant must be hotter than it')
  }
  if (passiveCooling) {
    positive('passive cooling conductance', passiveCooling.conductanceWPerK)
    temperature('ambient', passiveCooling.ambientTemperatureK)
  }
  fraction('carnotFraction', power.carnotFraction)
  fraction('maxEfficiency', power.maxEfficiency)
  temperature('cold end of the cycle', power.coldTemperatureK)

  for (const [id, rate] of Object.entries(physics.inputRatesPerS ?? {})) {
    positive(`input rate of "${id}"`, rate)
    require(id in referenceInputs, `the rate of "${id}" needs a reference input`)
  }
  for (const id of RATED_INPUTS) {
    const value = referenceInputs[id]
    require(value === undefined || value === 1, `"${id}" must be 1 at the reference point`)
  }
  for (const id of POSITION_INPUTS) {
    const value = referenceInputs[id]
    require(value === undefined || (value >= 0 && value <= 1), `"${id}" must be from 0 to 1`)
  }
  const inlet = referenceInputs.inletTemperatureK
  if (inlet !== undefined) {
    require(cooling.kind === 'loop' &&
      isClose(
        inlet,
        cooling.inletTemperatureK,
      ), 'the reference inlet input does not match the loop inlet temperature')
  }
  return problems
}

/** What a readout shows at the reference point, where it follows directly from the parameters. */
function referenceReadout({ thermal }: ReactorPhysics, id: ReadoutId): number | undefined {
  const { fuel, cooling } = thermal
  const loop = cooling.kind === 'loop' ? cooling : undefined
  const coolantK =
    cooling.kind === 'loop'
      ? (cooling.inletTemperatureK + cooling.outletTemperatureK) / 2
      : cooling.temperatureK
  switch (id) {
    case 'thermalPower':
      return thermal.ratedPowerW
    case 'thermalPowerFraction':
      return 1
    case 'fuelTemperature':
      return fuel.kind === 'solid' ? fuel.temperatureK : coolantK
    case 'fuelCentrelineTemperature':
      return fuel.kind === 'solid'
        ? coolantK + fuel.centrelineFactor * (fuel.temperatureK - coolantK)
        : undefined
    case 'coolantOutletTemperature':
      return loop?.outletTemperatureK ?? coolantK
    case 'moderatorTemperature':
      return thermal.moderator?.temperatureK
    case 'voidFraction':
      return loop?.boiling?.voidFraction
    case 'boilingMargin':
      return loop?.saturationTemperatureK && loop.saturationTemperatureK - loop.outletTemperatureK
    case 'freezingMargin':
      return loop?.freezingTemperatureK && loop.inletTemperatureK - loop.freezingTemperatureK
    default:
      return undefined
  }
}

/** Readouts that need a parameter the types leave optional. */
function checkReadoutSources({ physics, controls }: ReactorData): string[] {
  const { cooling, fuel, moderator } = physics.thermal
  const loop = cooling.kind === 'loop' ? cooling : undefined
  const missing: Partial<Record<ReadoutId, boolean>> = {
    fuelCentrelineTemperature: fuel.kind !== 'solid',
    coolantInletTemperature: !loop,
    coolantFlow: !loop,
    pressure: loop?.pressurePa === undefined,
    boilingMargin: loop?.saturationTemperatureK === undefined,
    freezingMargin: loop?.freezingTemperatureK === undefined,
    voidFraction: !loop?.boiling,
    moderatorTemperature: !moderator,
    heatPipeLoad: !!loop,
  }
  return controls.readouts
    .filter((readout) => missing[readout.id])
    .map((readout) => `readout "${readout.id}": the physics data has nothing to work it out from`)
}

function checkLimits({ physics, controls }: ReactorData): string[] {
  const problems: string[] = []
  const readoutIds = controls.readouts.map((readout) => readout.id)

  for (const id of findRepeats(physics.limits.map((limit) => limit.id))) {
    problems.push(`limit "${id}" is listed twice`)
  }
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
    const start = referenceReadout(physics, limit.readout)
    if (
      start !== undefined &&
      (limit.direction === 'above' ? start >= limit.amber : start <= limit.amber)
    ) {
      problems.push(`limit "${limit.id}": already crossed at the reference point`)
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
    if (control.kind === 'action') {
      if (!physics.actions?.includes(control.action)) {
        problems.push(`control "${control.label}": the physics has no action "${control.action}"`)
      }
      continue
    }
    const { label, min, max, step, default: start } = control
    if (!(min < max) || start < min || start > max) {
      problems.push(`control "${label}": the default must be between min and max`)
    }
    const stepsToDefault = (start - min) / step
    if (!(step > 0) || Math.abs(stepsToDefault - Math.round(stepsToDefault)) > 1e-6) {
      problems.push(`control "${label}": the default is not on a step`)
    }
    if (control.kind === 'visual') continue

    for (const unit of control.unitIndex === undefined ? [0, 1] : [control.unitIndex]) {
      const key = `${control.input} ${unit}`
      if (setInputs.has(key)) problems.push(`control "${label}": input is already in use`)
      setInputs.add(key)
    }
    if (control.unitIndex !== undefined && physics.unitCount !== 2) {
      problems.push(`control "${label}": this plant has only one reactor`)
    }
    if (!INPUT_UNITS[control.input].includes(control.unit)) {
      problems.push(`control "${label}": "${control.unit}" is the wrong unit`)
    }
    if (
      POSITION_INPUTS.includes(control.input) &&
      (toEngine(min, control.unit) < 0 || toEngine(max, control.unit) > 1)
    ) {
      problems.push(`control "${label}": the range goes past fully in or fully out`)
    }
    const reference = physics.referenceInputs[control.input]
    if (reference === undefined) {
      problems.push(`control "${label}": no reference input "${control.input}"`)
    } else if (!isClose(toEngine(start, control.unit), reference)) {
      problems.push(`control "${label}": the default does not match the physics reference point`)
    }
  }
  for (const id of findRepeats(controls.readouts.map((readout) => readout.id))) {
    problems.push(`readout "${id}" is listed twice`)
  }
  for (const { id, unit } of controls.readouts) {
    if (!READOUT_UNITS[id].includes(unit)) {
      problems.push(`readout "${id}": "${unit}" is the wrong unit`)
    }
  }
  return problems
}

function isDate(text: string): boolean {
  const time = Date.parse(`${text}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text)
}

/** The number the comparison page uses must be one the fact card shows, or inside its range. */
function factMatchesText({ text, value }: QuantityFact): boolean {
  const numbers = (text.match(/\d[\d,]*(\.\d+)?/g) ?? []).map((n) => Number(n.replaceAll(',', '')))
  return value >= Math.min(...numbers) && value <= Math.max(...numbers)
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
    if (!URL.canParse(source.url) || !source.url.startsWith('https://')) {
      problems.push(`source "${source.id}": use a full https link`)
    }
    if (!isDate(source.checked)) problems.push(`source "${source.id}": bad date`)
  }
  for (const [name, fact] of Object.entries(content.facts)) {
    if ('value' in fact && typeof fact.value === 'number' && !factMatchesText(fact)) {
      problems.push(`fact "${name}": the value ${fact.value} does not match "${fact.text}"`)
    }
    if (fact.asOf !== undefined && !isDate(fact.asOf)) problems.push(`fact "${name}": bad date`)
  }
  return problems
}

/** Find mistakes the type checker cannot see. Returns an empty list when the data is good. */
export function validateReactor(data: ReactorData): string[] {
  const text = collectText([data.meta, data.controls, data.content])
  return [
    ...findBadNumbers(data).map((path) => `${path} is not a number`),
    ...checkPhysics(data),
    ...checkReadoutSources(data),
    ...checkLimits(data),
    ...checkControls(data),
    ...checkContent(data),
    ...text.filter((line) => line.includes(EM_DASH)).map((line) => `em dash in "${line}"`),
  ]
}
