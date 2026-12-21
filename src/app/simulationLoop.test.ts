import { afterEach, describe, expect, it, vi } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { EngineSnapshot, ReactorEngine } from '../data/types'
import { FIXED_STEP_S } from '../physics/engine'
import { createSimulationStore, type Speed } from '../store/simulation'
import { createSimulationLoop, MAX_FRAME_MS } from './simulationLoop'
import { controlDefaults } from './startSimulation'

/** Every engine the loop makes, with spies on its methods. */
const engines: ReactorEngine[] = []

vi.mock('../physics/engine', async (importOriginal) => {
  const original = await importOriginal<typeof import('../physics/engine')>()
  return {
    ...original,
    createEngine: (...args: Parameters<typeof original.createEngine>) => {
      const real = original.createEngine(...args)
      const engine: ReactorEngine = {
        step: vi.fn(real.step),
        scram: vi.fn(real.scram),
        setAction: vi.fn(real.setAction),
        reset: vi.fn(real.reset),
        snapshot: vi.fn(real.snapshot),
      }
      engines.push(engine)
      return engine
    },
  }
})

afterEach(() => {
  engines.length = 0
})

function start(speed: Speed = 1) {
  const store = createSimulationStore()
  store.getState().load('pwr', controlDefaults(pwr.controls))
  store.getState().setSpeed(speed)
  const loop = createSimulationLoop(store, pwr.physics)
  const engine = engines.at(-1)!
  const snapshot = () => store.getState().snapshot!
  const steps = () => vi.mocked(engine.step).mock.calls.length
  /** Runs frames of `frameMs` until `wallMs` of wall time has passed. */
  const run = (wallMs: number, frameMs: number) => {
    for (let doneMs = 0; doneMs < wallMs - 1e-9; doneMs += frameMs) loop.frame(frameMs)
  }
  return { store, loop, engine, snapshot, steps, run }
}

describe('simulation loop', () => {
  it('publishes a snapshot as soon as it is made, with every limited readout', () => {
    const { snapshot, steps } = start()
    expect(snapshot().timeS).toBe(0)
    expect(steps()).toBe(0)
    for (const limit of pwr.physics.limits) {
      expect(Number.isFinite(snapshot().readouts[limit.readout])).toBe(true)
    }
  })

  it('always steps by the fixed timestep', () => {
    const { loop, engine } = start(60)
    loop.frame(16.7)
    loop.frame(33.3)
    const dts = vi.mocked(engine.step).mock.calls.map(([dtS]) => dtS)
    expect(dts.length).toBeGreaterThan(0)
    expect(new Set(dts)).toEqual(new Set([FIXED_STEP_S]))
  })

  it.each([
    [0, 0],
    [1, 1],
    [10, 10],
    [60, 60],
  ] as const)('at speed %s, 1 s of wall time is %s s of simulated time', (speed, simulatedS) => {
    const { run, snapshot, steps } = start(speed)
    run(1000, 1000 / 60)
    expect(snapshot().timeS).toBeCloseTo(simulatedS, 9)
    expect(steps()).toBe(Math.round(simulatedS / FIXED_STEP_S))
  })

  it('carries the rest of a step over to the next frame', () => {
    const { loop, store, steps } = start(1)
    loop.frame(7)
    expect(steps()).toBe(1)
    expect(store.getState().stats?.stepsPerFrame).toBe(1)
    loop.frame(3)
    expect(steps()).toBe(2)
    loop.frame(4)
    expect(steps()).toBe(2)
    loop.frame(1)
    expect(steps()).toBe(3)
  })

  it('counts at most 100 ms of wall time in one frame', () => {
    const slow = start(1)
    slow.loop.frame(60_000)
    expect(slow.snapshot().timeS).toBeCloseTo(MAX_FRAME_MS / 1000, 9)

    const fast = start(60)
    fast.loop.frame(5_000)
    expect(fast.steps()).toBe((60 * MAX_FRAME_MS) / 1000 / FIXED_STEP_S)
  })

  it('ignores a wall time that is negative or not a number, and caps Infinity', () => {
    const { loop, steps, snapshot } = start(60)
    loop.frame(-50)
    loop.frame(Number.NaN)
    expect(steps()).toBe(0)
    expect(snapshot().timeS).toBe(0)
    loop.frame(Infinity)
    expect(steps()).toBe((60 * MAX_FRAME_MS) / 1000 / FIXED_STEP_S)
    expect(Number.isFinite(snapshot().timeS)).toBe(true)
    expect(snapshot().timeS).toBeCloseTo((60 * MAX_FRAME_MS) / 1000, 9)
  })

  it('saves nothing past the cap for later', () => {
    const { loop, steps } = start(1)
    loop.frame(10_000)
    const after = steps()
    loop.frame(0)
    expect(steps()).toBe(after)
  })

  it('gives the same result at any frame rate', () => {
    const at30 = start(10)
    const at144 = start(10)
    at30.run(3000, 1000 / 30)
    at144.run(3000, 1000 / 144)
    expect(at144.snapshot().timeS).toBeCloseTo(at30.snapshot().timeS, 9)
    expect(at144.snapshot().readouts).toEqual(at30.snapshot().readouts)
  })

  it('makes one snapshot per frame, not one per step', () => {
    const { loop, engine } = start(60)
    const before = vi.mocked(engine.snapshot).mock.calls.length
    loop.frame(16)
    expect(vi.mocked(engine.snapshot).mock.calls.length).toBe(before + 1)
  })

  it('records the steps and their cost for each frame', () => {
    const { loop, store } = start(60)
    loop.frame(16)
    const stats = store.getState().stats!
    expect(stats.stepsPerFrame).toBe(192)
    expect(stats.frameCostMs).toBeGreaterThanOrEqual(0)
  })

  it('makes no new options or stats objects from frame to frame', () => {
    const { loop, store } = start(1)
    const publish = vi.spyOn(store.getState(), 'publish')
    loop.frame(16)
    const stats = store.getState().stats
    loop.frame(20)
    expect(store.getState().stats).toBe(stats)
    expect(stats?.stepsPerFrame).toBe(4)
    store.getState().reset()
    loop.frame(16)
    loop.frame(16)
    const options = publish.mock.calls.map(([, options]) => options)
    expect(options).toHaveLength(4)
    expect(options[1]).toBe(options[0])
    expect(options[3]).toBe(options[0])
    expect(options[2]).not.toBe(options[0])
    expect(options[2]?.newRun).toBe(true)
    expect(options[2]?.stats).toBe(stats)
  })

  it('does not write to the store while paused with nothing to do', () => {
    const { loop, store } = start(0)
    const listener = vi.fn()
    store.subscribe(listener)
    loop.frame(16)
    expect(listener).not.toHaveBeenCalled()
  })

  it('passes the slider targets to the engine', () => {
    const { loop, store, engine, run, snapshot } = start(60)
    // A little further out than the reference point in the data, so power rises a little.
    const rodsOut = pwr.physics.referenceInputs.rodWithdrawal! + 0.05
    store.getState().setTarget('rodWithdrawal', rodsOut)
    loop.frame(16)
    expect(vi.mocked(engine.step).mock.calls.at(-1)![1].rodWithdrawal).toBe(rodsOut)
    run(5000, 16)
    expect(snapshot().rodWithdrawal).toBeCloseTo(rodsOut, 9)
    expect(snapshot().readouts.thermalPowerFraction).toBeGreaterThan(1)
  })

  it('runs a SCRAM from the queue, even while paused', () => {
    const { loop, store, snapshot } = start(0)
    store.getState().scram()
    loop.frame(16)
    expect(snapshot().scram).toEqual({ atTimeS: 0, cause: 'manual' })
    expect(store.getState().commands).toEqual([])
  })

  it('runs commands in order before it steps', () => {
    const { loop, store, engine } = start(1)
    store.getState().setAction('loss-of-flow', true)
    store.getState().scram()
    loop.frame(16)
    expect(engine.setAction).toHaveBeenCalledWith('loss-of-flow', true)
    expect(engine.scram).toHaveBeenCalledWith('manual')
    const order = (spy: unknown) => vi.mocked(spy as () => void).mock.invocationCallOrder[0]!
    expect(order(engine.setAction)).toBeLessThan(order(engine.scram))
    expect(order(engine.scram)).toBeLessThan(order(engine.step))
  })

  it('records the cause of an automatic SCRAM', () => {
    const { store, run, snapshot } = start(60)
    store.getState().setTarget('rodWithdrawal', 1)
    store.getState().setTarget('boronPpm', 600)
    run(10_000, 16)
    const scram = snapshot().scram
    expect(scram).not.toBeNull()
    expect(scram!.cause).not.toBe('manual')
    expect(pwr.physics.limits.map((limit) => limit.id)).toContain(scram!.cause)
  })

  it('resets the engine and raises the run number in the same store update', () => {
    const { loop, store, snapshot, engine } = start(10)
    loop.frame(100)
    store.getState().setTarget('rodWithdrawal', 0.5)
    store.getState().scram()
    loop.frame(100)
    const runBefore = store.getState().run
    const updates: { run: number; snapshot: EngineSnapshot | null }[] = []
    store.subscribe((state) => updates.push({ run: state.run, snapshot: state.snapshot }))

    store.getState().reset()
    loop.frame(16)
    expect(engine.reset).toHaveBeenCalledOnce()
    expect(snapshot().scram).toBeNull()
    expect(snapshot().timeS).toBeCloseTo(0.16, 9)
    expect(store.getState().run).toBe(runBefore + 1)
    // The run number never changes without the new snapshot.
    const published = updates.filter((update) => update.run !== runBefore)
    expect(published).toHaveLength(1)
    expect(published[0]!.snapshot).toBe(snapshot())
    // The engine steps with the defaults that the reset put back.
    expect(vi.mocked(engine.step).mock.calls.at(-1)![1]).toEqual(controlDefaults(pwr.controls))
  })

  it('does nothing after it is disposed', () => {
    const { loop, store, steps } = start(60)
    const before = store.getState().snapshot
    loop.dispose()
    store.getState().scram()
    loop.frame(16)
    expect(steps()).toBe(0)
    expect(store.getState().snapshot).toBe(before)
    expect(store.getState().commands).toHaveLength(1)
  })
})
