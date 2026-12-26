import type { LimitParams, ReactorData, ReadoutDefinition, ReadoutId } from '../data/types'
import { limitsOf } from '../ui/status'
import { LIMIT_MARGINS } from '../ui/text'

/** One reading on the page, ready for a `Readout` or a `TrendReadout`. */
export interface ShownReadout {
  /** Unique on the page. */
  readonly key: string
  readonly definition: ReadoutDefinition
  /** In engine units. Called often. */
  readonly getValue: () => number | undefined
  readonly limits: readonly LimitParams[]
  /** True for a value the UI works out, such as the margin to a limit. */
  readonly derived: boolean
}

export interface ReadoutPlan {
  /** Large values with a trend chart. */
  readonly trends: readonly ShownReadout[]
  /** One line each, in the data's order, with the margins after the last margin in the data. */
  readonly rows: readonly ShownReadout[]
  /** The decay heat row, which moves to the top after a SCRAM. Undefined if the reactor has none. */
  readonly decayHeat: ShownReadout | undefined
}

/**
 * Works out what the readings panel shows, once for each reactor. `read` gives a live readout in
 * engine units.
 */
export function planReadouts(
  { physics, controls }: Pick<ReactorData, 'physics' | 'controls'>,
  read: (id: ReadoutId) => number | undefined,
): ReadoutPlan {
  const shown = (definition: ReadoutDefinition): ShownReadout => ({
    key: definition.id,
    definition,
    getValue: () => read(definition.id),
    limits: limitsOf(physics.limits, definition.id),
    derived: false,
  })
  const trends = controls.readouts.filter((definition) => definition.trend).map(shown)
  const rows = controls.readouts.filter((definition) => !definition.trend).map(shown)
  const margins = physics.limits.flatMap((limit) => marginOf(limit, read) ?? [])

  // Margins are temperature differences, so they go after the last one in the data.
  const lastMargin = rows.findLastIndex((row) => row.definition.unit === 'Δ°C')
  const at = lastMargin < 0 ? rows.length : lastMargin + 1
  rows.splice(at, 0, ...margins)

  return { trends, rows, decayHeat: rows.find((row) => row.definition.id === 'decayHeat') }
}

/**
 * How far a value is from the level that shuts the reactor down, or from its red level if the limit
 * has no SCRAM. Positive while the value is on the safe side. Its own limits match the original, so
 * it turns amber and red at the same moments. Only for limits that have words in `LIMIT_MARGINS`.
 */
function marginOf(
  limit: LimitParams,
  read: (id: ReadoutId) => number | undefined,
): ShownReadout | undefined {
  const text = LIMIT_MARGINS[limit.id]
  if (!text) return undefined
  const trip = limit.scram ?? limit.red
  const sign = limit.direction === 'above' ? 1 : -1
  const margin: LimitParams = {
    id: limit.id,
    readout: limit.readout,
    direction: 'below',
    amber: sign * (trip - limit.amber),
    red: sign * (trip - limit.red),
  }
  return {
    key: `margin-${limit.id}`,
    definition: { id: limit.readout, label: text.label, unit: 'Δ°C', decimals: 0, help: text.help },
    getValue: () => {
      const value = read(limit.readout)
      return value === undefined ? undefined : sign * (trip - value)
    },
    limits: limit.amber === limit.red ? [] : [margin],
    derived: true,
  }
}
