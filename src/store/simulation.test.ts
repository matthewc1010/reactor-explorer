import { describe, expect, it } from 'vitest'
import type { EngineSnapshot } from '../data/types'
import { createSimulationStore } from './simulation'

const snapshot = (timeS: number) => ({ timeS }) as unknown as EngineSnapshot

describe('simulation store', () => {
  it('starts a new run with the defaults when a reactor opens', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', { rodWithdrawal: 0.7 })
    const state = store.getState()
    expect(state.reactorId).toBe('pwr')
    expect(state.run).toBe(1)
    expect(state.targets).toEqual({ rodWithdrawal: 0.7 })
    expect(state.snapshot).toBeNull()
  })

  it('clears the old snapshot, commands and stats on a change of reactor', () => {
    const store = createSimulationStore()
    const { load, publish, scram } = store.getState()
    load('pwr', {})
    publish(snapshot(5), { stats: { stepsPerFrame: 2, frameCostMs: 0.1 } })
    scram()
    load('bwr', {})
    const state = store.getState()
    expect(state.run).toBe(2)
    expect(state.snapshot).toBeNull()
    expect(state.commands).toEqual([])
    expect(state.stats).toBeNull()
  })

  it('ignores a target that is not a finite number', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', { boronPpm: 900 })
    store.getState().setTarget('boronPpm', Number.NaN)
    store.getState().setTarget('boronPpm', Infinity)
    expect(store.getState().targets.boronPpm).toBe(900)
    store.getState().setTarget('boronPpm', 1000)
    expect(store.getState().targets.boronPpm).toBe(1000)
  })

  it('queues commands in order and hands each one over once', () => {
    const store = createSimulationStore()
    const { scram, setAction, takeCommands } = store.getState()
    scram()
    setAction('loss-of-flow', true)
    expect(takeCommands()).toEqual([
      { kind: 'scram' },
      { kind: 'action', action: 'loss-of-flow', active: true },
    ])
    expect(takeCommands()).toEqual([])
  })

  it('puts the sliders back to their defaults on reset and queues the engine reset', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', { rodWithdrawal: 0.7 })
    store.getState().setTarget('rodWithdrawal', 0.9)
    store.getState().reset()
    expect(store.getState().targets).toEqual({ rodWithdrawal: 0.7 })
    expect(store.getState().takeCommands()).toEqual([{ kind: 'reset' }])
  })

  it('raises the run number in the same update as the new snapshot', () => {
    const store = createSimulationStore()
    store.getState().load('pwr', {})
    const seen: [number, number | undefined][] = []
    store.subscribe((state) => seen.push([state.run, state.snapshot?.timeS]))
    store.getState().publish(snapshot(3))
    store.getState().publish(snapshot(0), { newRun: true })
    expect(seen).toEqual([
      [1, 3],
      [2, 0],
    ])
  })

  it('keeps the last stats when a publish has none', () => {
    const store = createSimulationStore()
    const stats = { stepsPerFrame: 12, frameCostMs: 0.4 }
    store.getState().publish(snapshot(1), { stats })
    store.getState().publish(snapshot(2))
    expect(store.getState().stats).toBe(stats)
  })

  it('stores the speed', () => {
    const store = createSimulationStore()
    store.getState().setSpeed(60)
    expect(store.getState().speed).toBe(60)
  })

  it('changes one view setting, keeps the others, and keeps them all when the reactor changes', () => {
    const store = createSimulationStore()
    expect(store.getState().view).toEqual({ lowGraphics: false, showLabels: true })
    store.getState().setView({ lowGraphics: true })
    expect(store.getState().view).toEqual({ lowGraphics: true, showLabels: true })
    store.getState().load('pwr', {})
    store.getState().setView({ showLabels: false })
    expect(store.getState().view).toEqual({ lowGraphics: true, showLabels: false })
  })
})
