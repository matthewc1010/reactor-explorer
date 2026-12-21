import type {
  EngineSnapshot,
  LimitParams,
  ReactorControls,
  ReadoutDefinition,
  ReadoutId,
} from '../data/types'
import { formatReadout } from './format'
import { READOUTS, STATUS } from './text'

export type LimitLevel = 'normal' | 'amber' | 'red'
/** `unknown`: a value that has a limit is missing, so nobody can say that all is well. */
export type StatusLevel = LimitLevel | 'unknown' | 'scram'

export interface Status {
  readonly level: StatusLevel
  /** One plain sentence. */
  readonly message: string
}

const SEVERITY: Readonly<Record<LimitLevel, number>> = { normal: 0, amber: 1, red: 2 }

/** A warning clears after the value has been back inside for this long. */
const CLEAR_AFTER_MS = 2000
/** Or at once, when the value is inside by this share of the distance from amber to red. */
const CLEAR_MARGIN = 0.5

/** NaN and Infinity are faults, not readings. */
function isReading(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value)
}

/** The level of one value, or null if the value is missing. */
export function limitLevel(value: number | undefined, limit: LimitParams): LimitLevel | null {
  if (!isReading(value)) return null
  const sign = limit.direction === 'above' ? 1 : -1
  if (sign * value > sign * limit.red) return 'red'
  if (sign * value > sign * limit.amber) return 'amber'
  return 'normal'
}

/** Follows one limit over time. Returns the level to show. */
type LimitTracker = (value: number | undefined, nowMs: number) => LimitLevel

/**
 * A warning starts at once but is slow to clear, so a value that hovers at a limit does not make it
 * flicker. While the value is missing, the last level stays.
 *
 * Red clears to amber first. It goes straight to normal only when the value is also clearly inside
 * the amber line. So a value that falls from red to just under the amber line shows amber until that
 * warning clears in its turn, and does not flick to normal and back.
 */
export function trackLimit(limit: LimitParams): LimitTracker {
  let level: LimitLevel = 'normal'
  let insideSinceMs: number | null = null
  const margin = Math.abs(limit.red - limit.amber) * CLEAR_MARGIN
  /** True when `value` is inside `edge` by at least the margin. Only called for a value inside it. */
  const clearlyInside = (value: number, edge: number) =>
    margin > 0 && Math.abs(value - edge) >= margin

  return (value, nowMs) => {
    const next = limitLevel(value, limit)
    if (next === null) return level
    if (SEVERITY[next] >= SEVERITY[level]) {
      level = next
      insideSinceMs = null
      return level
    }
    insideSinceMs ??= nowMs
    const edge = level === 'red' ? limit.red : limit.amber
    if (!clearlyInside(value!, edge) && nowMs - insideSinceMs < CLEAR_AFTER_MS) return level
    if (level === 'red' && next === 'normal' && !clearlyInside(value!, limit.amber)) {
      // Inside the amber line, but only just: the amber warning now has to clear on its own.
      level = 'amber'
      insideSinceMs = nowMs
      return level
    }
    level = next
    insideSinceMs = null
    return level
  }
}

export interface ReadoutState {
  readonly text: string
  /** False when the text is words, such as "Steady". */
  readonly isNumber: boolean
  readonly level: LimitLevel
  /** "High" or "Too low", for example. Empty when the level is normal. */
  readonly levelText: string
}

/** Follows one readout over time, with every limit that acts on it. The worst one shows. */
export function trackReadout(
  definition: Pick<ReadoutDefinition, 'id' | 'unit' | 'decimals'>,
  limits: readonly LimitParams[],
): (value: number | undefined, nowMs: number) => ReadoutState {
  const trackers = limits.map(trackLimit)

  return (value, nowMs) => {
    let level: LimitLevel = 'normal'
    let direction: LimitParams['direction'] = 'above'
    for (const [index, limit] of limits.entries()) {
      const next = trackers[index]!(value, nowMs)
      if (SEVERITY[next] <= SEVERITY[level]) continue
      level = next
      direction = limit.direction
    }
    // "No data" beside "Too high" would not make sense. The banner keeps the warning.
    if (!isReading(value)) level = 'normal'
    return {
      ...formatReadout(value, definition),
      level,
      levelText: level === 'normal' ? '' : READOUTS.limit[direction][level],
    }
  }
}

/**
 * Follows the whole reactor, for the status banner. A SCRAM comes first, then the worst limit, then a
 * missing value. Call it about ten times a second with the real time. It returns the same object until
 * the status changes, so it is safe as the result of a store selector.
 */
export function trackPlantStatus(
  limits: readonly LimitParams[],
  messages: ReactorControls['limitMessages'],
): (snapshot: Pick<EngineSnapshot, 'scram' | 'readouts'>, nowMs: number) => Status {
  const trackers = limits.map(trackLimit)
  let status: Status = { level: 'normal', message: STATUS.normal }

  function read({ scram, readouts }: Pick<EngineSnapshot, 'scram' | 'readouts'>, nowMs: number) {
    let worst: Status = { level: 'normal', message: STATUS.normal }
    let severity = 0
    let missing = false
    for (const [index, { id, readout }] of limits.entries()) {
      // Every tracker runs each time, also after a SCRAM, so that none of them falls behind.
      const level = trackers[index]!(readouts[readout], nowMs)
      missing ||= !isReading(readouts[readout])
      if (level === 'normal' || SEVERITY[level] <= severity) continue
      severity = SEVERITY[level]
      worst = { level, message: messages[id]?.[level] ?? STATUS.limit }
    }
    if (scram) {
      const message =
        scram.cause === 'manual'
          ? STATUS.manualScram
          : (messages[scram.cause]?.scram ?? STATUS.automaticScram)
      return { level: 'scram', message } satisfies Status
    }
    if (missing && severity === 0)
      return { level: 'unknown', message: STATUS.missing } satisfies Status
    return worst
  }

  return (snapshot, nowMs) => {
    const next = read(snapshot, nowMs)
    if (next.level !== status.level || next.message !== status.message) status = next
    return status
  }
}

/** The limits that act on one readout. */
export function limitsOf(limits: readonly LimitParams[], readout: ReadoutId): LimitParams[] {
  return limits.filter((limit) => limit.readout === readout)
}
