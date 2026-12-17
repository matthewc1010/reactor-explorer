/** Part of a path, in metres from its start. */
export type Span = readonly [from: number, to: number]

/** Evenly spaced places for arrows, only where they can be seen, and away from the ends. */
export function arrowPlaces(spans: readonly Span[], spacing: number): number[] {
  return spans.flatMap(([from, to]) => {
    const count = Math.max(1, Math.round((to - from) / spacing))
    return Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count)
  })
}
