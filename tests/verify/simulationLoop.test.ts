/**
 * Independent tests for step 1.7, the simulation loop. Written from the criteria in ROADMAP.md, the
 * store contract in src/store/simulation.ts, the types in src/data/types.ts and the public exports of
 * src/physics/engine.ts, before src/app/simulationLoop.ts was read.
 *
 * Contract from the criteria:
 *   createSimulationLoop(store: SimulationStoreApi, physics: ReactorPhysics): SimulationLoop
 *   SimulationLoop = { frame(elapsedMs: number): void; dispose(): void }
 *
 * Rate, worked out from the criteria: one frame counts min(elapsedMs, 100) ms of wall time. Simulated
 * time is wall time x speed. The engine moves in whole steps of FIXED_STEP_S (5 ms) and the rest is
 * carried over to the next frame. So after frames of lengths d1, d2, ... at speed v, the number of
 * steps is floor(sum(min(di, 100)) x v / 5 ms). Example: frames of 3.3 ms at 1x give 3.3, 6.6, 9.9,
 * 13.2, 16.5, 19.8, 23.1 ms, so 0, 1, 1, 2, 3, 3, 4 steps. Without the carry-over it would stay at 0.
 *
 * Where a total falls exactly on a step boundary, floating point may put it either side, so the
 * helper `expectSteps` allows either whole number in that case only.
 *
 * Step 2.1: the loop tests now run on the frozen Phase 1 stub and its sliders (stubFixture.ts), because
 * some use stub numbers (rods at 0.7, a fuel limit just above the stub's 1281 K). The tests that read
 * every reactor's data, and the slider ends of the real PWR, still use the real data. One real PWR test
 * was added: rods out raises power through the loop, from the real default.
 */
import { describe, expect, test } from 'vitest'
import { createSimulationLoop } from '../../src/app/simulationLoop'
import { pwr as pwrData } from '../../src/data/reactors/pwr'
import { REACTOR_DATA } from '../../src/data/reactors'
import type {
  EngineInputs,
  EngineSnapshot,
  LimitParams,
  ReactorData,
  ReactorPhysics,
  ReadoutId,
} from '../../src/data/types'
import { toEngine } from '../../src/data/units'
import { createEngine, FIXED_STEP_S } from '../../src/physics/engine'
import {
  createSimulationStore,
  type Speed,
  type SimulationStoreApi,
} from '../../src/store/simulation'
import { stubData, stubPwr } from './stubFixture'

const pwr = stubPwr
const STEP_MS = FIXED_STEP_S * 1000
const LONG = 120_000

/** Control defaults in engine units, as the page would load them. */
function defaultsOf(data: ReactorData): EngineInputs {
  const out: Partial<Record<string, number>> = {}
  for (const control of data.controls.controls) {
    if (control.kind === 'slider') out[control.input] = toEngine(control.default, control.unit)
  }
  return out as EngineInputs
}

function setUp(physics: ReactorPhysics = pwr, speed: Speed = 1, data: ReactorData = stubData) {
  const store = createSimulationStore()
  store.getState().load('pwr', defaultsOf(data))
  store.getState().setSpeed(speed)
  const loop = createSimulationLoop(store, physics)
  return { store, loop }
}

function snap(store: SimulationStoreApi): EngineSnapshot {
  const s = store.getState().snapshot
  if (s === null) throw new Error('no snapshot in the store')
  return s
}

const stepsOf = (s: EngineSnapshot) => Math.round(s.timeS / FIXED_STEP_S)

/** Steps for a simulated time in ms: the floor, or either side when it sits on a boundary. */
function expectSteps(actual: number, simulatedMs: number, label = '') {
  const x = simulatedMs / STEP_MS
  const low = Math.floor(x - 1e-6)
  const high = Math.floor(x + 1e-6)
  if (low === high) expect(actual, `${label} ${simulatedMs} ms`).toBe(low)
  else expect([low, high], `${label} ${simulatedMs} ms`).toContain(actual)
}

const read = (snapshot: EngineSnapshot, id: ReadoutId): number => {
  const value = snapshot.readouts[id]
  if (value === undefined) throw new Error(`no readout "${id}"`)
  return value
}

/** Run frames of one length. */
function frames(loop: { frame(ms: number): void }, count: number, ms: number) {
  for (let i = 0; i < count; i++) loop.frame(ms)
}

describe('a snapshot is published as soon as the loop is made', () => {
  const all = Object.entries(REACTOR_DATA) as [string, ReactorData][]

  test.each(all)('%s: before any frame, with every limited readout present', (_id, data) => {
    const store = createSimulationStore()
    store.getState().load(data.meta.id, defaultsOf(data))
    expect(store.getState().snapshot).toBeNull()
    createSimulationLoop(store, data.physics)
    const s = snap(store)
    expect(s.timeS).toBe(0)
    expect(s.scram).toBeNull()
    for (const limit of data.physics.limits) {
      const value = s.readouts[limit.readout]
      expect(Number.isFinite(value), `${limit.readout} is ${value}`).toBe(true)
    }
  })

  test('it is the same as a new engine at time zero', () => {
    const { store } = setUp()
    expect(snap(store)).toEqual(createEngine(pwr).snapshot())
  })

  test('making the loop does not change the sliders or the speed', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', defaultsOf(stubData))
    store.getState().setSpeed(10)
    const before = store.getState().targets
    createSimulationLoop(store, pwr)
    expect(store.getState().targets).toEqual(before)
    expect(store.getState().speed).toBe(10)
  })
})

describe('fixed timestep', () => {
  test.each([1, 10, 60] as const)(
    'at %dx the loop gives exactly what the engine gives in fixed steps with the targets',
    (speed) => {
      const { store, loop } = setUp(pwr, speed)
      store.getState().setTarget('rodWithdrawal', 0.65)
      store.getState().setTarget('load', 0.8)
      frames(loop, 30, 1000 / 60)
      const s = snap(store)
      const engine = createEngine(pwr)
      const { targets } = store.getState()
      for (let i = 0; i < stepsOf(s); i++) engine.step(FIXED_STEP_S, targets)
      expect(s).toEqual(engine.snapshot())
      expect(stepsOf(s)).toBeGreaterThan(0)
    },
    LONG,
  )

  test.each([1, 10, 60] as const)(
    'at %dx, 60 and 30 frames a second give the same result',
    (speed) => {
      // 2 s of wall time, then 1.3 ms more so that the total is not on a step boundary.
      const fast = setUp(pwr, speed)
      const slow = setUp(pwr, speed)
      for (const { store } of [fast, slow]) store.getState().setTarget('boronPpm', 780)
      frames(fast.loop, 120, 1000 / 60)
      frames(slow.loop, 60, 1000 / 30)
      fast.loop.frame(1.3)
      slow.loop.frame(1.3)
      const a = snap(fast.store)
      const b = snap(slow.store)
      expectSteps(stepsOf(a), 2001.3 * speed)
      expect(a).toEqual(b)
    },
    LONG,
  )

  test(
    '144 frames a second and uneven frames give the same steps as the wall time says',
    () => {
      // A fixed list of uneven frame lengths from 4 ms to 47 ms.
      const lengths = Array.from({ length: 200 }, (_, i) => 4 + ((i * 37) % 44) + 0.17)
      const uneven = setUp(pwr, 10)
      let wallMs = 0
      for (const ms of lengths) {
        uneven.loop.frame(ms)
        wallMs += ms
        expectSteps(stepsOf(snap(uneven.store)), wallMs * 10, 'uneven')
      }
      const quick = setUp(pwr, 10)
      frames(quick.loop, 144 * 3, 1000 / 144)
      quick.loop.frame(0.9)
      expectSteps(stepsOf(snap(quick.store)), 3000.9 * 10, '144 fps')
    },
    LONG,
  )
})

describe('speed', () => {
  test.each([1, 10, 60] as const)(
    'at %dx simulated time is wall time x speed after every frame',
    (speed) => {
      const { store, loop } = setUp(pwr, speed)
      let wallMs = 0
      for (let i = 0; i < 50; i++) {
        const before = stepsOf(snap(store))
        loop.frame(16.613)
        wallMs += 16.613
        const now = stepsOf(snap(store))
        expectSteps(now, wallMs * speed, `frame ${i}`)
        // The stats say how many steps this frame ran.
        expect(store.getState().stats?.stepsPerFrame).toBe(now - before)
      }
      // 830.65 ms of wall time: 166 steps at 1x, 1661 at 10x, 9967 at 60x.
      expect(stepsOf(snap(store))).toBe({ 1: 166, 10: 1661, 60: 9967 }[speed])
    },
    LONG,
  )

  test('the part of a step that is left over is carried to the next frame', () => {
    const { store, loop } = setUp(pwr, 1)
    const seen: number[] = []
    for (let i = 0; i < 7; i++) {
      loop.frame(3.3)
      seen.push(stepsOf(snap(store)))
    }
    expect(seen).toEqual([0, 1, 1, 2, 3, 3, 4])
    // Frames shorter than one step still add up: 100 frames of 4.9 ms are 490 ms, so 98 steps, from
    // 23.1 + 490 = 513.1 ms in all, which is 102 steps.
    frames(loop, 100, 4.9)
    expect(stepsOf(snap(store))).toBe(102)
  })

  test('pause stops simulated time, and the sliders do not reach the engine while paused', () => {
    const { store, loop } = setUp(pwr, 10)
    frames(loop, 10, 16.613)
    const before = snap(store)
    store.getState().setSpeed(0)
    store.getState().setTarget('rodWithdrawal', 0.4)
    frames(loop, 600, 1000 / 60)
    const paused = snap(store)
    expect(paused.timeS).toBe(before.timeS)
    expect(paused.inputs).toEqual(before.inputs)
    expect(paused.rodWithdrawal).toBe(before.rodWithdrawal)
  })

  test('coming back from pause does not jump', () => {
    const { store, loop } = setUp(pwr, 0)
    frames(loop, 600, 1000 / 60)
    expect(snap(store).timeS).toBe(0)
    store.getState().setSpeed(1)
    loop.frame(16.613)
    expect(stepsOf(snap(store))).toBe(3)
  })

  test('changing speed between frames uses the new speed from the next frame', () => {
    const { store, loop } = setUp(pwr, 60)
    frames(loop, 10, 16.613) // 9967.8 ms simulated
    store.getState().setSpeed(1)
    frames(loop, 10, 16.613) // 166.13 ms more
    store.getState().setSpeed(10)
    frames(loop, 10, 16.613) // 1661.3 ms more
    // 11795.23 ms in all, so 2359 steps. How the rest of a step is carried across a change of speed
    // is not set by the criteria, so one step either way is allowed here.
    expect(Math.abs(stepsOf(snap(store)) - 2359)).toBeLessThanOrEqual(1)
  })
})

describe('one frame counts at most 100 ms of wall time', () => {
  test.each([1, 10, 60] as const)(
    'at %dx, a 5 s frame from a hidden tab moves only 100 ms x speed, with nothing saved for later',
    (speed) => {
      const { store, loop } = setUp(pwr, speed)
      // A part step first, so that no total is on a boundary: 102.7 ms x speed is 20.54, 205.4 and
      // 1232.4 steps, and 119.313 ms x speed is 23.86, 238.6 and 1431.8 steps.
      loop.frame(2.7)
      loop.frame(5000)
      expectSteps(stepsOf(snap(store)), 102.7 * speed, 'after the long frame')
      loop.frame(0)
      expectSteps(stepsOf(snap(store)), 102.7 * speed, 'after a frame of 0 ms')
      loop.frame(16.613)
      expectSteps(stepsOf(snap(store)), 119.313 * speed, 'after a normal frame')
    },
  )

  test('a frame of exactly 100 ms counts in full', () => {
    const { store, loop } = setUp(pwr, 60)
    loop.frame(2.7)
    loop.frame(100)
    expect(stepsOf(snap(store))).toBe(1232)
  })

  test('a frame length that is not a sensible number does not break the run', () => {
    const { store, loop } = setUp(pwr, 10)
    frames(loop, 5, 16.613)
    const before = snap(store)
    for (const bad of [Number.NaN, -50]) {
      loop.frame(bad)
      const s = snap(store)
      expect(s.timeS, `after frame(${bad})`).toBe(before.timeS)
      for (const value of Object.values(s.readouts)) expect(value).not.toBeNaN()
    }
    loop.frame(Infinity)
    // At most the 100 ms cap.
    expect(snap(store).timeS - before.timeS).toBeLessThanOrEqual(1 + 1e-9)
    for (const value of Object.values(snap(store).readouts)) expect(value).not.toBeNaN()
  })
})

describe('sliders change the engine inputs', () => {
  test('a slider moved between frames reaches the engine on the next frame', () => {
    const { store, loop } = setUp(pwr, 1)
    frames(loop, 5, 16.613)
    store.getState().setTarget('rodWithdrawal', 0.6)
    // Not before a frame has run.
    expect(snap(store).inputs.rodWithdrawal).toBe(0.7)
    loop.frame(16.613)
    expect(snap(store).inputs.rodWithdrawal).toBeLessThan(0.7)
  })

  // Step 2.1: run for the stub and for the real PWR. The time is worked out from the data: the longest
  // trip from a default to a slider end at that input's rate, plus 10 s. (The stub needs 100 s, for
  // boron 800 to 1000 ppm at 2 ppm/s; the first version used a fixed 240 s.)
  test.each([
    ['the stub PWR', stubData],
    ['the real PWR', pwrData],
  ] as const)(
    'every slider of %s at its minimum and its maximum reaches the engine',
    (_name, data) => {
      const physics: ReactorPhysics = { ...data.physics, limits: [] }
      let longestS = 0
      for (const control of data.controls.controls) {
        if (control.kind !== 'slider') continue
        const rate = physics.inputRatesPerS?.[control.input]
        if (rate === undefined) continue
        const from = toEngine(control.default, control.unit)
        for (const end of [control.min, control.max]) {
          longestS = Math.max(longestS, Math.abs(toEngine(end, control.unit) - from) / rate)
        }
      }
      const frameCount = Math.ceil(((longestS + 10) * 1000) / (100 * 60))
      for (const control of data.controls.controls) {
        if (control.kind !== 'slider') continue
        for (const end of [control.min, control.max]) {
          const { store, loop } = setUp(physics, 60, data)
          const value = toEngine(end, control.unit)
          store.getState().setTarget(control.input, value)
          frames(loop, frameCount, 100)
          expect(snap(store).inputs[control.input], `${control.input} at ${end}`).toBeCloseTo(
            value,
            6,
          )
        }
      }
    },
    LONG,
  )

  test(
    'rods out raises power through the loop',
    () => {
      const { store, loop } = setUp(pwr, 60)
      store.getState().setTarget('rodWithdrawal', 0.75)
      frames(loop, 50, 100) // 300 s
      expect(read(snap(store), 'thermalPowerFraction')).toBeGreaterThan(1.005)
      expect(snap(store).scram).toBeNull()
    },
    LONG,
  )

  test(
    'rods out raises power through the loop with the real PWR (step 2.1)',
    () => {
      // 5% further out than the real default, as in pwr.test.ts criterion 4. The stub took +5% to 1.07.
      const physics = pwrData.physics
      const from = physics.referenceInputs.rodWithdrawal ?? NaN
      const { store, loop } = setUp(physics, 60, pwrData)
      store.getState().setTarget('rodWithdrawal', Math.min(1, from + 0.05))
      frames(loop, 50, 100) // 300 s
      expect(read(snap(store), 'thermalPowerFraction')).toBeGreaterThan(1.001)
      expect(snap(store).scram).toBeNull()
    },
    LONG,
  )
})

describe('commands: SCRAM, reset and actions', () => {
  test('SCRAM is recorded as manual, at the time before the frame steps, and power falls', () => {
    const { store, loop } = setUp(pwr, 1)
    frames(loop, 20, 16.613)
    const beforeS = snap(store).timeS
    store.getState().scram()
    loop.frame(16.613)
    const s = snap(store)
    expect(s.scram).toEqual({ atTimeS: beforeS, cause: 'manual' })
    expect(store.getState().commands).toEqual([])
    store.getState().setSpeed(10)
    frames(loop, 30, 16.613) // about 5 s more
    expect(snap(store).fissionFraction).toBeLessThan(0.1)
    expect(snap(store).rodWithdrawal).toBe(0)
    expect(snap(store).turbineFlowFraction).toBeLessThan(0.5)
  })

  test('commands run in the order they were given: SCRAM then reset leaves no SCRAM', () => {
    const { store, loop } = setUp(pwr, 1)
    frames(loop, 20, 16.613)
    store.getState().scram()
    store.getState().reset()
    loop.frame(16.613)
    const s = snap(store)
    expect(s.scram).toBeNull()
    expect(stepsOf(s)).toBeLessThanOrEqual(4)
  })

  test('commands run in the order they were given: reset then SCRAM leaves a SCRAM at time 0', () => {
    const { store, loop } = setUp(pwr, 1)
    frames(loop, 20, 16.613)
    store.getState().reset()
    store.getState().scram()
    loop.frame(16.613)
    expect(snap(store).scram).toEqual({ atTimeS: 0, cause: 'manual' })
  })

  test('an action this reactor does not have is taken and does nothing', () => {
    const { store, loop } = setUp(pwr, 1)
    store.getState().setAction('loss-of-flow', true)
    loop.frame(16.613)
    expect(store.getState().commands).toEqual([])
    expect(snap(store).activeActions).toEqual([])
  })

  test('SCRAM and reset pressed while paused are not lost', () => {
    // Interpretation of "SCRAM and reset work": a button pressed while paused must take effect, and
    // not wait in the queue until the user starts the clock again.
    const { store, loop } = setUp(pwr, 10)
    frames(loop, 20, 16.613)
    store.getState().setSpeed(0)
    store.getState().scram()
    loop.frame(16.613)
    expect(snap(store).scram?.cause).toBe('manual')
    const run = store.getState().run
    store.getState().reset()
    loop.frame(16.613)
    expect(snap(store).scram).toBeNull()
    expect(snap(store).timeS).toBe(0)
    expect(store.getState().run).toBe(run + 1)
  })
})

describe('reset', () => {
  test(
    'raises the run number in the same store update as the new snapshot, and only once',
    () => {
      const { store, loop } = setUp(pwr, 10)
      const seen: { run: number; timeS: number | undefined; scram: boolean }[] = []
      const stop = store.subscribe((state) =>
        seen.push({
          run: state.run,
          timeS: state.snapshot?.timeS,
          scram: state.snapshot?.scram != null,
        }),
      )
      store.getState().setTarget('rodWithdrawal', 0.6)
      frames(loop, 30, 16.613)
      store.getState().scram()
      frames(loop, 30, 16.613)
      const runBefore = store.getState().run
      store.getState().reset()
      frames(loop, 30, 16.613)
      stop()

      expect(store.getState().run).toBe(runBefore + 1)
      let changes = 0
      for (let i = 1; i < seen.length; i++) {
        const last = seen[i - 1]!
        const now = seen[i]!
        const timeWentBack = (now.timeS ?? 0) < (last.timeS ?? 0)
        const runWentUp = now.run !== last.run
        // A snapshot from the new run never appears under the old run number, and the run number never
        // goes up while the old snapshot is still there.
        expect(timeWentBack, `update ${i}: time went back without a new run`).toBe(runWentUp)
        if (runWentUp) {
          changes++
          expect(now.run).toBe(last.run + 1)
          expect(now.scram).toBe(false)
          // The first snapshot of the new run is at most one frame in: 16.613 ms x 10 = 33 steps.
          expect(now.timeS!).toBeLessThanOrEqual(34 * FIXED_STEP_S)
        }
      }
      expect(changes).toBe(1)
    },
    LONG,
  )

  test(
    'after a reset the run is the same as a new one',
    () => {
      const used = setUp(pwr, 60)
      used.store.getState().setTarget('boronPpm', 700)
      used.store.getState().setTarget('coolantFlow', 0.3)
      frames(used.loop, 20, 100)
      used.store.getState().scram()
      frames(used.loop, 5, 100)
      used.store.getState().reset()
      expect(used.store.getState().targets).toEqual(defaultsOf(stubData))
      frames(used.loop, 20, 16.613)
      const s = snap(used.store)
      // 20 x 16.613 ms x 60 = 19935.6 ms, so 3987 steps. Whether the part of a step left over from before
      // the reset is kept is not set by the criteria, so one step either way is allowed.
      expect(Math.abs(stepsOf(s) - 3987)).toBeLessThanOrEqual(1)
      // The same as a new engine run for that many steps with the default sliders.
      const fresh = createEngine(pwr)
      for (let i = 0; i < stepsOf(s); i++) fresh.step(FIXED_STEP_S, defaultsOf(stubData))
      expect(s).toEqual(fresh.snapshot())
      expect(s.inputs).toEqual(pwr.referenceInputs)
    },
    LONG,
  )
})

describe('automatic SCRAM through the loop', () => {
  test(
    'pulling boron out trips on the power limit, and the cause stays recorded',
    () => {
      const { store, loop } = setUp(pwr, 60)
      store.getState().setTarget('boronPpm', 600)
      let tripped: EngineSnapshot | null = null
      for (let i = 0; i < 400 && tripped === null; i++) {
        loop.frame(100)
        if (snap(store).scram !== null) tripped = snap(store)
      }
      expect(tripped?.scram?.cause).toBe('power')
      expect(tripped!.scram!.atTimeS).toBeLessThanOrEqual(tripped!.timeS)
      frames(loop, 20, 100)
      expect(snap(store).scram).toEqual(tripped!.scram)
      expect(snap(store).fissionFraction).toBeLessThan(0.1)
    },
    LONG,
  )

  test(
    'a fuel temperature limit gives its own cause',
    () => {
      // The stub PWR starts at about 1281 K at the fuel centre. 770 ppm adds 240 pcm and warms it.
      const limit: LimitParams = {
        id: 'fuel-temperature',
        readout: 'fuelCentrelineTemperature',
        direction: 'above',
        amber: 1290,
        red: 1300,
        scram: 1310,
      }
      const { store, loop } = setUp({ ...pwr, limits: [limit] }, 60)
      store.getState().setTarget('boronPpm', 770)
      frames(loop, 40, 100) // 240 s
      expect(snap(store).scram?.cause).toBe('fuel-temperature')
    },
    LONG,
  )
})

describe('time per frame', () => {
  test('is measured at 60x and written to the store with the steps', () => {
    const { store, loop } = setUp(pwr, 60)
    loop.frame(16.613)
    const stats = store.getState().stats
    expect(stats).not.toBeNull()
    // 16.613 ms x 60 = 996.78 ms simulated: 199 steps.
    expect(stats!.stepsPerFrame).toBe(199)
    expect(Number.isFinite(stats!.frameCostMs)).toBe(true)
    expect(stats!.frameCostMs).toBeGreaterThanOrEqual(0)
  })

  test('the store is written once per frame that runs steps, and never more', () => {
    const { store, loop } = setUp(pwr, 60)
    let updates = 0
    const stop = store.subscribe(() => updates++)
    for (let i = 0; i < 20; i++) {
      const before = updates
      loop.frame(16.613)
      expect(updates - before).toBe(1)
    }
    store.getState().setSpeed(0)
    const before = updates
    loop.frame(16.613)
    expect(updates - before).toBeLessThanOrEqual(1)
    stop()
  })
})

describe('dispose', () => {
  test('after dispose a frame writes nothing and takes no commands', () => {
    const { store, loop } = setUp(pwr, 10)
    frames(loop, 5, 16.613)
    loop.dispose()
    const kept = store.getState().snapshot
    let updates = 0
    const stop = store.subscribe(() => updates++)
    loop.frame(16.613)
    expect(updates).toBe(0)
    store.getState().scram()
    updates = 0
    loop.frame(16.613)
    expect(updates).toBe(0)
    expect(store.getState().commands).toEqual([{ kind: 'scram' }])
    expect(store.getState().snapshot).toBe(kept)
    stop()
    expect(() => loop.dispose()).not.toThrow()
  })

  test('changing reactor starts a clean run, and the old loop cannot write over it', () => {
    const { store, loop: old } = setUp(pwr, 10)
    store.getState().setTarget('rodWithdrawal', 0.6)
    store.getState().scram()
    frames(old, 30, 16.613)
    const runBefore = store.getState().run

    // A second reactor: the same stub at a different size, so its snapshot is easy to tell apart.
    const other: ReactorPhysics = {
      ...pwr,
      thermal: { ...pwr.thermal, ratedPowerW: 1000e6 },
    }
    old.dispose()
    store.getState().load('bwr', other.referenceInputs)
    const next = createSimulationLoop(store, other)
    expect(store.getState().run).toBeGreaterThan(runBefore)
    const first = snap(store)
    expect(first.timeS).toBe(0)
    expect(first.scram).toBeNull()
    expect(read(first, 'thermalPower')).toBeCloseTo(1000e6, -3)
    expect(first.inputs).toEqual(other.referenceInputs)

    old.frame(16.613)
    expect(snap(store)).toBe(first)
    next.frame(16.613)
    expect(read(snap(store), 'thermalPower')).toBeCloseTo(1000e6, -6)
    expect(stepsOf(snap(store))).toBe(33)
  })
})
