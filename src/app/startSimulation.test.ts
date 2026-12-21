import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { pwr } from '../data/reactors/pwr'
import type { ReactorData } from '../data/types'
import { createSimulationStore } from '../store/simulation'
import { type FakeFrames, installFakeFrames } from '../ui/testFrames'
import { controlDefaults, startSimulation } from './startSimulation'

let frames: FakeFrames
const runFrame = (frameMs?: number) => frames.runFrame(frameMs)

beforeEach(() => {
  frames = installFakeFrames({ startMs: 1000, mockNow: true })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('the control defaults in engine units are the reference inputs', () => {
  const defaults = controlDefaults(pwr.controls)
  expect(Object.keys(defaults).sort()).toEqual(Object.keys(pwr.physics.referenceInputs).sort())
  for (const [id, value] of Object.entries(pwr.physics.referenceInputs)) {
    expect(defaults[id as keyof typeof defaults]).toBeCloseTo(value, 9)
  }
})

test('opening a reactor loads it and has a snapshot before the first frame', () => {
  const store = createSimulationStore()
  const stop = startSimulation(store, pwr)
  const state = store.getState()
  expect(state.reactorId).toBe('pwr')
  expect(state.targets).toEqual(controlDefaults(pwr.controls))
  expect(state.snapshot?.timeS).toBe(0)
  stop()
})

test('the animation frames drive the simulation at the chosen speed', () => {
  const store = createSimulationStore()
  const stop = startSimulation(store, pwr)
  store.getState().setSpeed(10)
  runFrame() // starts the clock
  for (let i = 0; i < 50; i++) runFrame(20)
  expect(store.getState().snapshot!.timeS).toBeCloseTo(10, 9)
  stop()
})

test('coming back to a hidden tab does not cause a jump', () => {
  const store = createSimulationStore()
  const stop = startSimulation(store, pwr)
  runFrame()
  const before = store.getState().snapshot!.timeS
  // The browser runs no frames while the tab is hidden, so the next one comes a minute later.
  runFrame(60_000)
  expect(store.getState().snapshot!.timeS - before).toBeCloseTo(0.1, 9)
  stop()
})

test('stopping leaves no loop running and closes the reactor', () => {
  const store = createSimulationStore()
  const stop = startSimulation(store, pwr)
  runFrame()
  runFrame()
  stop()
  expect(frames.booked()).toBe(0)
  expect(store.getState().reactorId).toBeNull()
  expect(store.getState().snapshot).toBeNull()
})

test('a change of reactor starts a clean simulation and stops the old one', () => {
  const store = createSimulationStore()
  const other: ReactorData = { ...pwr, meta: { ...pwr.meta, id: 'smr-pwr' } }
  const stopFirst = startSimulation(store, pwr)
  runFrame()
  for (let i = 0; i < 10; i++) runFrame(50)
  store.getState().scram()
  runFrame(50)
  const firstRun = store.getState().run

  stopFirst()
  const stopSecond = startSimulation(store, other)
  const state = store.getState()
  expect(state.reactorId).toBe('smr-pwr')
  expect(state.run).toBeGreaterThan(firstRun)
  expect(state.snapshot?.timeS).toBe(0)
  expect(state.snapshot?.scram).toBeNull()

  // Only one listener is left, so each frame moves time on once.
  runFrame()
  runFrame(50)
  expect(store.getState().snapshot!.timeS).toBeCloseTo(0.05, 9)
  stopSecond()
  expect(frames.booked()).toBe(0)
})
