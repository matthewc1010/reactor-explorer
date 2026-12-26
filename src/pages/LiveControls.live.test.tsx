import { Profiler } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { controlDefaults } from '../app/startSimulation'
import { pwr } from '../data/reactors/pwr'
import type { EngineInputs, EngineSnapshot, ReadoutId, ScramState } from '../data/types'
import { createEngine, FIXED_STEP_S } from '../physics/engine'
import { useSimulation } from '../store/simulation'
import { type FakeFrames, installFakeFrames } from '../ui/testFrames'
import { createTestRoot, settle, type TestRoot, waitFor } from '../ui/testRenderer'
import { AFTER_SCRAM, STATUS } from '../ui/text'
import { LiveControls } from './LiveControls'

/**
 * The live panel on the real client path, fed by snapshots as the simulation loop would. Every value
 * writes itself to the page from the shared loop, so the page text below is what a user would see.
 */

const { limitMessages } = pwr.controls
const defaults = controlDefaults(pwr.controls)

let frames: FakeFrames
let root: TestRoot
let commits = 0
/** Errors that React caught. Each test ends with none. */
let errors: unknown[] = []
let engine: ReturnType<typeof createEngine>

beforeEach(async () => {
  frames = installFakeFrames({ startMs: 1000, mockNow: true })
  // The parts of a browser that the trend charts use. The test renderer's canvas cannot draw.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }))

  engine = createEngine(pwr.physics)
  useSimulation.getState().load('pwr', defaults)
  useSimulation.getState().publish(engine.snapshot())
  commits = 0
  errors = []
  root = createTestRoot((error) => errors.push(error))
  root.render(
    <Profiler id="live" onRender={() => commits++}>
      <LiveControls data={pwr} />
    </Profiler>,
  )
  await waitFor(() => root.html().includes(STATUS.normal))
  frames.runFrame(120)
})

afterEach(async () => {
  root.unmount()
  // Let the effects clean up while the fake frames are still there.
  await settle(20)
  expect(errors).toEqual([])
  useSimulation.getState().load(null, {})
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * Publishes a snapshot, then runs frames and lets React render until the page shows `text`, up to a
 * deadline. React renders on its own queue, so one wait is not always enough on a busy machine. The
 * test asserts after, so a wrong screen still fails.
 */
async function show(snapshot: EngineSnapshot, text: string, options?: { newRun?: boolean }) {
  useSimulation.getState().publish(snapshot, options)
  const end = Date.now() + 3000
  do {
    await settle()
    frames.runFrame(120)
    await settle()
  } while (!root.html().includes(text) && Date.now() < end)
}

/** The real snapshot with some readouts changed. */
function withReadouts(
  readouts: Partial<Record<ReadoutId, number>>,
  scram: ScramState | null = null,
): EngineSnapshot {
  const snapshot = engine.snapshot()
  return { ...snapshot, scram, readouts: { ...snapshot.readouts, ...readouts } }
}

function stepEngine(seconds: number, inputs: EngineInputs) {
  for (let i = 0; i < Math.round(seconds / FIXED_STEP_S); i++) engine.step(FIXED_STEP_S, inputs)
}

const countOf = (text: string) => root.html().split(text).length - 1

test('the readouts show live values without rendering the panel again', async () => {
  const before = commits
  for (let frame = 0; frame < 120; frame++) {
    stepEngine(0.25, { ...defaults, boronPpm: defaults.boronPpm! + 50 })
    useSimulation.getState().publish(engine.snapshot())
    frames.runFrame(16)
    // Gives React the chance to render after each snapshot, as a browser frame would.
    await settle()
  }
  expect(commits).toBe(before)
  // The values are on the page all the same: the power has fallen below 100%.
  const level = Number(/Power level<.*?class="_value_[^"]*">([0-9.]+)</.exec(root.html())?.[1])
  expect(level).toBeGreaterThan(50)
  expect(level).toBeLessThan(100)
})

test('reactivity shows in pcm and in dollars', async () => {
  await show(withReadouts({ reactivity: 650 }), '+1.00 dollars')
  expect(root.html()).toMatch(/\+650<\/span>/)
  expect(root.html()).toMatch(/\+\$1\.00<\/span>/)
  expect(root.html()).toContain('+1.00 dollars')
})

describe('warnings', () => {
  const boiling = pwr.physics.limits.find((limit) => limit.id === 'boiling-margin')!
  const messages = limitMessages['boiling-margin']!

  test('turn amber, then red, then go back to normal, in the banner and the readout', async () => {
    expect(root.html()).toContain(STATUS.normal)
    expect(root.html()).not.toContain('data-level="amber"')

    await show(withReadouts({ boilingMargin: (boiling.amber + boiling.red) / 2 }), messages.amber)
    expect(root.html()).toContain(messages.amber)
    expect(root.html()).toContain('data-level="amber"')
    expect(root.html()).toContain('>Low<')

    await show(withReadouts({ boilingMargin: boiling.red - 1 }), messages.red)
    expect(root.html()).toContain(messages.red)
    expect(root.html()).toContain('data-level="red"')
    expect(root.html()).toContain('>Too low<')

    await show(withReadouts({ boilingMargin: boiling.amber + 10 }), STATUS.normal)
    expect(root.html()).toContain(STATUS.normal)
    expect(root.html()).not.toMatch(/data-level="(amber|red)"/)
  })

  test('are announced politely, once for each change', async () => {
    const polite = () => /role="status"[^>]*>(.*?)<\/div><div role="alert"/.exec(root.html())?.[1]
    await show(withReadouts({ boilingMargin: boiling.red - 1 }), messages.red)
    expect(polite()).toContain(messages.red)
    const after = commits
    // The same warning on every step does not render the banner again.
    for (let i = 0; i < 20; i++)
      await show(withReadouts({ boilingMargin: boiling.red - 1 - i / 10 }), messages.red)
    expect(commits).toBe(after)
  })
})

describe('a SCRAM', () => {
  test('from a crossed limit trips the reactor, names its cause and moves decay heat up', async () => {
    // Rods fully out with little boron: power climbs until a limit trips the reactor.
    for (let i = 0; i < 600 && !engine.snapshot().scram; i++)
      stepEngine(1, { ...defaults, rodWithdrawal: 1, boronPpm: 600 })
    const tripped = engine.snapshot()
    expect(tripped.scram?.cause).not.toBe('manual')
    const cause = tripped.scram!.cause as keyof typeof limitMessages
    await show(tripped, AFTER_SCRAM.title)

    expect(root.html()).toMatch(
      new RegExp(`role="alert"[^>]*><div[^>]*data-level="scram".*${limitMessages[cause]!.scram}`),
    )
    expect(root.html()).toContain(AFTER_SCRAM.title)
    expect(countOf('>Decay heat<')).toBe(1)
  })

  test('from low coolant flow says so', async () => {
    const message = limitMessages['coolant-flow']!.scram!
    await show(withReadouts({ coolantFlow: 0.3 }, { atTimeS: 4, cause: 'coolant-flow' }), message)
    expect(root.html()).toContain(limitMessages['coolant-flow']!.scram)
  })

  test('by hand says so, and a reset clears it', async () => {
    engine.scram('manual')
    stepEngine(5.5, defaults)
    await show(engine.snapshot(), AFTER_SCRAM.title)
    expect(root.html()).toContain(STATUS.manualScram)
    expect(root.html()).toContain(AFTER_SCRAM.title)
    expect(root.html()).toMatch(/Time since shutdown.*?>0:05</)

    useSimulation.getState().reset()
    engine.reset()
    await show(engine.snapshot(), STATUS.normal, { newRun: true })
    expect(root.html()).toContain(STATUS.normal)
    expect(root.html()).not.toContain(AFTER_SCRAM.title)
    expect(countOf('>Decay heat<')).toBe(1)
  })
})
