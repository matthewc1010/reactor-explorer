import type { EngineSnapshot, LimitParams, ReactorControls, ReadoutId } from '../data/types'
import { STATUS } from './text'

export type LimitLevel = 'normal' | 'amber' | 'red'
export type StatusLevel = LimitLevel | 'scram'

export interface Status {
  readonly level: StatusLevel
  /** One plain sentence. */
  readonly message: string
}

const SEVERITY: Readonly<Record<LimitLevel, number>> = { normal: 0, amber: 1, red: 2 }

/** How close a value is to a limit. Missing values are normal: there is nothing to warn about. */
export function limitLevel(value: number | undefined, limit: LimitParams): LimitLevel {
  if (value === undefined) return 'normal'
  const sign = limit.direction === 'above' ? 1 : -1
  if (sign * value > sign * limit.red) return 'red'
  if (sign * value > sign * limit.amber) return 'amber'
  return 'normal'
}

export interface ReadoutLevel {
  readonly level: LimitLevel
  readonly direction: LimitParams['direction']
}

/** The worst level of every limit on one readout. */
export function readoutLevel(
  value: number | undefined,
  limits: readonly LimitParams[],
): ReadoutLevel {
  let level: LimitLevel = 'normal'
  let direction: LimitParams['direction'] = 'above'
  for (const limit of limits) {
    const next = limitLevel(value, limit)
    if (SEVERITY[next] > SEVERITY[level]) {
      level = next
      direction = limit.direction
    }
  }
  return { level, direction }
}

/** What the status banner says. A SCRAM comes first, then the worst limit. */
export function plantStatus(
  { scram, readouts }: Pick<EngineSnapshot, 'scram' | 'readouts'>,
  limits: readonly LimitParams[],
  messages: ReactorControls['limitMessages'],
): Status {
  if (scram) {
    const message =
      scram.cause === 'manual'
        ? STATUS.manualScram
        : (messages[scram.cause]?.scram ?? STATUS.automaticScram)
    return { level: 'scram', message }
  }
  let worst: Status = { level: 'normal', message: STATUS.normal }
  let severity = 0
  for (const limit of limits) {
    const level = limitLevel(readouts[limit.readout], limit)
    const message = level === 'normal' ? undefined : messages[limit.id]?.[level]
    if (level === 'normal' || !message || SEVERITY[level] <= severity) continue
    severity = SEVERITY[level]
    worst = { level, message }
  }
  return worst
}

/** The limits that act on one readout. */
export function limitsOf(limits: readonly LimitParams[], readout: ReadoutId): LimitParams[] {
  return limits.filter((limit) => limit.readout === readout)
}
