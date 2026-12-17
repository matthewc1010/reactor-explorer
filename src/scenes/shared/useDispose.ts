import { useEffect } from 'react'

/** Frees the GPU memory of things made with `useMemo` when they change or the part goes away. */
export function useDispose(...things: readonly ({ dispose(): void } | null)[]): void {
  useEffect(
    () => () => {
      for (const thing of things) thing?.dispose()
    },
    // The things themselves are the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    things,
  )
}
