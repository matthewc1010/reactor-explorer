import { create } from 'zustand'
import type {
  EngineActionId,
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  ReactorId,
} from '../data/types'

/** Simulation speeds the user can pick. Zero is paused. */
export const SPEEDS = [0, 1, 10, 60] as const
export type Speed = (typeof SPEEDS)[number]

/** Requests from the UI. The loop runs them before its next step, in order. */
export type SimulationCommand =
  | { readonly kind: 'scram' }
  | { readonly kind: 'reset' }
  | { readonly kind: 'action'; readonly action: EngineActionId; readonly active: boolean }

/**
 * What the last frame cost, written by the loop. Used for the Web Worker decision and the dev pages.
 * Read-only for readers. The loop keeps one object and updates it in place each frame, so a hook that
 * selects `stats` will not re-render. Read it with `getState()`.
 */
export interface LoopStats {
  /** Fixed engine steps run in the last frame. */
  readonly stepsPerFrame: number
  /** Time spent stepping the engine in the last frame, ms of wall time. */
  readonly frameCostMs: number
}

/**
 * How the page draws the reactor. Set by the common controls, read by the 3D scenes. These change
 * rarely, so a scene may read them with a hook. They stay the same when the reactor changes.
 */
export interface ViewSettings {
  /** Turns off bloom and shadows and uses less detail. */
  readonly lowGraphics: boolean
  /** Shows the part labels in the 3D scene. */
  readonly showLabels: boolean
}

export interface SimulationState {
  /** The reactor being simulated, or null when no reactor page is open. */
  readonly reactorId: ReactorId | null
  /** Goes up by one at each reset and each change of reactor. Charts clear when it changes. */
  readonly run: number
  readonly speed: Speed
  /** Slider targets in engine units. The engine moves towards them at its own input rates. */
  readonly targets: EngineInputs
  /** The targets a reset goes back to: the control defaults, in engine units. */
  readonly defaults: EngineInputs
  /**
   * The latest engine state, written by the loop once per frame. Null until the loop has made the
   * engine. Read it with `getState()` in per-frame code, not with a hook.
   */
  readonly snapshot: EngineSnapshot | null
  /** Commands the loop has not taken yet. */
  readonly commands: readonly SimulationCommand[]
  /** The same object from frame to frame, updated in place by the loop. See `LoopStats`. */
  readonly stats: LoopStats | null
  readonly view: ViewSettings
}

export interface SimulationActions {
  /** Open a reactor, or close it with null. Starts a new run with the given defaults as targets. */
  load(reactorId: ReactorId | null, defaults: EngineInputs): void
  /** Ignores a value that is not a finite number. */
  setTarget(id: EngineInputId, value: number): void
  setSpeed(speed: Speed): void
  scram(): void
  /** Sliders go back to their defaults at once, and the loop resets the engine. */
  reset(): void
  setAction(action: EngineActionId, active: boolean): void
  /** For the loop only: take the queued commands and clear the queue. */
  takeCommands(): readonly SimulationCommand[]
  /**
   * For the loop only: write the engine state. With `newRun`, the run number goes up in the same
   * update, so a chart never joins two runs.
   */
  publish(snapshot: EngineSnapshot, options?: { newRun?: boolean; stats?: LoopStats }): void
  /** Change some view settings and keep the rest. */
  setView(change: Partial<ViewSettings>): void
}

export type SimulationStore = SimulationState & SimulationActions

const EMPTY: readonly SimulationCommand[] = []

export const DEFAULT_VIEW: ViewSettings = { lowGraphics: false, showLabels: true }

/** Make a store. The app uses `useSimulation`. Tests make their own. */
export function createSimulationStore() {
  return create<SimulationStore>()((set, get) => ({
    reactorId: null,
    run: 0,
    speed: 1,
    targets: {},
    defaults: {},
    snapshot: null,
    commands: EMPTY,
    stats: null,
    view: DEFAULT_VIEW,

    load(reactorId, defaults) {
      set((state) => ({
        reactorId,
        run: state.run + 1,
        targets: defaults,
        defaults,
        snapshot: null,
        commands: EMPTY,
        stats: null,
      }))
    },

    setTarget(id, value) {
      if (!Number.isFinite(value)) return
      set((state) => ({ targets: { ...state.targets, [id]: value } }))
    },

    setSpeed(speed) {
      set({ speed })
    },

    scram() {
      set((state) => ({ commands: [...state.commands, { kind: 'scram' }] }))
    },

    reset() {
      set((state) => ({
        targets: state.defaults,
        commands: [...state.commands, { kind: 'reset' }],
      }))
    },

    setAction(action, active) {
      set((state) => ({ commands: [...state.commands, { kind: 'action', action, active }] }))
    },

    takeCommands() {
      const { commands } = get()
      if (commands.length > 0) set({ commands: EMPTY })
      return commands
    },

    publish(snapshot, options) {
      set((state) => ({
        snapshot,
        run: options?.newRun ? state.run + 1 : state.run,
        stats: options?.stats ?? state.stats,
      }))
    },

    setView(change) {
      set((state) => ({ view: { ...state.view, ...change } }))
    },
  }))
}

/** The app's one simulation store. */
export const useSimulation = createSimulationStore()

/** The store object itself, with `getState`, `setState` and `subscribe`. */
export type SimulationStoreApi = ReturnType<typeof createSimulationStore>
