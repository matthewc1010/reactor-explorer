/**
 * Live page checks for steps 2.5 and 2.6 (2.5 criterion 7: "on the live page, each control moves the
 * engine outputs the right way"). Run with `playwright.verify.config.ts` in this folder.
 *
 * Expectations come from `../pwrSliders.test.ts` (written before the slider code was read). Here the
 * question is whether the page shows them:
 *   - Each slider is moved alone with the keyboard from a fresh reset, at 60x, and the page is read
 *     once at least 900 s of simulated time have passed (the 2.1 engine settles well inside that).
 *   - Each shown reading must equal the engine's own settled value for the same inputs, rounded the
 *     way the readout rounds it, within one unit of its last digit. The engine is run here in Node with
 *     the same data, for 1200 s.
 *   - Each direction from the table in `../pwrSliders.test.ts` must show on the page, whenever the
 *     engine's change is at least two units of the readout's last digit (smaller changes cannot be
 *     seen at the readout's precision).
 *   - Warnings, trips, the banner, SCRAM, reset and the "now" marks are checked against the 2.1 limits
 *     and the `limitMessages` sentences.
 * The page is read only through the DOM, as a user sees it. The store is not touched.
 */
import { expect, type Page, test } from '@playwright/test'
import { pwr as pwrData } from '../../../src/data/reactors/pwr'
import type {
  EngineInputId,
  EngineInputs,
  EngineSnapshot,
  ReadoutId,
} from '../../../src/data/types'
import { toDisplay, toEngine } from '../../../src/data/units'
import { createEngine, FIXED_STEP_S } from '../../../src/physics/engine'

const physics = pwrData.physics
const controls = pwrData.controls
const STATUS_NORMAL = 'Every reading is inside its normal range.'
const STATUS_MANUAL = 'You shut the reactor down. Decay heat still needs cooling.'

function sliderDef(input: EngineInputId) {
  const c = controls.controls.find((x) => x.kind === 'slider' && x.input === input)
  if (!c || c.kind !== 'slider') throw new Error(`no slider for ${input}`)
  return c
}

function readoutDef(id: ReadoutId) {
  const d = controls.readouts.find((r) => r.id === id)
  if (!d) throw new Error(`no readout ${id}`)
  return d
}

const defaults: EngineInputs = Object.fromEntries(
  controls.controls.flatMap((c) =>
    c.kind === 'slider' ? [[c.input, toEngine(c.default, c.unit)]] : [],
  ),
)

// The engine, run in Node --------------------------------------------------------------------------

function engineSettled(inputs: EngineInputs, seconds = 1200): EngineSnapshot {
  const engine = createEngine(physics)
  const steps = Math.round(seconds / FIXED_STEP_S)
  for (let i = 0; i < steps; i++) engine.step(FIXED_STEP_S, inputs)
  return engine.snapshot()
}

const fuelLimit = physics.limits.find((l) => l.id === 'fuel-temperature')
const fuelTripK = fuelLimit?.scram ?? fuelLimit?.red ?? NaN

/** The readings checked on the page: label on the page, engine value in display units, decimals. */
interface Shown {
  readonly key: string
  readonly label: string
  readonly decimals: number
  readonly fromEngine: (s: EngineSnapshot) => number
}

function shownReadout(key: string, id: ReadoutId): Shown {
  const d = readoutDef(id)
  return {
    key,
    label: d.label,
    decimals: d.decimals,
    fromEngine: (s) => toDisplay(s.readouts[id] ?? NaN, d.unit),
  }
}

const SHOWN: Shown[] = [
  shownReadout('power', 'thermalPowerFraction'),
  shownReadout('thermal', 'thermalPower'),
  shownReadout('electrical', 'electricalPower'),
  shownReadout('outlet', 'coolantOutletTemperature'),
  shownReadout('inlet', 'coolantInletTemperature'),
  shownReadout('centreline', 'fuelCentrelineTemperature'),
  shownReadout('boilingMargin', 'boilingMargin'),
  shownReadout('flow', 'coolantFlow'),
  {
    key: 'fuelMargin',
    label: 'Margin to fuel limit',
    decimals: 0,
    fromEngine: (s) => fuelTripK - (s.readouts.fuelCentrelineTemperature ?? NaN),
  },
]

/** From `../pwrSliders.test.ts`. 1: same way as the slider, -1: the other way. Others not fixed. */
const DIRECTIONS: Record<string, Partial<Record<string, 1 | -1>>> = {
  rodWithdrawal: {
    power: 1,
    electrical: 1,
    outlet: 1,
    centreline: 1,
    boilingMargin: -1,
    fuelMargin: -1,
  },
  boronPpm: {
    power: -1,
    electrical: -1,
    outlet: -1,
    centreline: -1,
    boilingMargin: 1,
    fuelMargin: 1,
  },
  coolantFlow: { power: 1, electrical: 1, outlet: -1, boilingMargin: 1 },
  inletTemperatureK: { power: -1, electrical: -1, inlet: 1 },
  load: { power: 1, electrical: 1, centreline: 1, fuelMargin: -1 },
}

// The page ---------------------------------------------------------------------------------------

const parse = (text: string) => Number(text.replace('−', '-').replace('+', ''))

interface PageReading {
  text: string
  level: string
}

async function readings(page: Page): Promise<Record<string, PageReading>> {
  return page.evaluate(() => {
    const out: Record<string, { text: string; level: string }> = {}
    for (const root of document.querySelectorAll<HTMLElement>('[data-level][data-size]')) {
      const label = root.querySelector('button')?.textContent ?? ''
      const value = root.children[2]?.children[0]?.textContent ?? ''
      if (!(label in out)) out[label] = { text: value, level: root.dataset.level ?? '' }
    }
    return out
  })
}

async function banner(page: Page): Promise<{ level: string; text: string }> {
  return page.evaluate(() => {
    const b = document.querySelector<HTMLElement>(
      '[role="status"] [data-level], [role="alert"] [data-level]',
    )
    return { level: b?.dataset.level ?? '', text: b?.textContent ?? '' }
  })
}

async function clockS(page: Page): Promise<number> {
  const text = await page.evaluate(() => {
    const label = [...document.querySelectorAll('span')].find(
      (s) => s.textContent === 'Simulated time',
    )
    return label?.nextElementSibling?.textContent ?? ''
  })
  const parts = text.split(':').map(Number)
  return parts.reduce((total, p) => total * 60 + p, 0)
}

async function waitForSimS(page: Page, seconds: number) {
  await expect
    .poll(() => clockS(page), { timeout: 300_000, intervals: [500] })
    .toBeGreaterThanOrEqual(seconds)
}

async function setSpeed(page: Page, label: '1x' | '10x' | '60x' | 'Pause') {
  await page.getByRole('radio', { name: new RegExp(`^${label}`) }).check({ force: true })
}

async function reset(page: Page) {
  // Pause first: at 60x the clock passes 5 s again within a tenth of a second of the reset.
  await setSpeed(page, 'Pause')
  await page.getByRole('button', { name: 'Reset to normal operation' }).click()
  await expect.poll(() => clockS(page), { timeout: 30_000 }).toBeLessThan(5)
}

function sliderInput(page: Page, input: EngineInputId) {
  return page.getByRole('slider', { name: sliderDef(input).label })
}

/** Moves a slider with the keyboard, as a user would, to a value in display units. */
async function setSlider(page: Page, input: EngineInputId, display: number) {
  const def = sliderDef(input)
  const box = sliderInput(page, input)
  await box.focus()
  if (display === def.min) await box.press('Home')
  else if (display === def.max) await box.press('End')
  else {
    const now = Number(await box.inputValue())
    const presses = Math.round((display - now) / def.step)
    const key = presses > 0 ? 'ArrowRight' : 'ArrowLeft'
    for (let i = 0; i < Math.abs(presses); i++) await box.press(key)
  }
  await expect(box).toHaveValue(String(display))
}

async function nowMark(page: Page, input: EngineInputId): Promise<string> {
  return sliderInput(page, input).evaluate((el) => {
    const root = el.closest('[data-disabled]')
    return root?.children[1]?.textContent ?? ''
  })
}

async function open(page: Page) {
  await page.goto('./#/reactor/pwr')
  await expect(page.getByRole('slider', { name: sliderDef('rodWithdrawal').label })).toBeVisible({
    timeout: 60_000,
  })
  await expect.poll(async () => (await banner(page)).level, { timeout: 30_000 }).toBe('normal')
}

const log: string[] = []
test.afterAll(() => {
  console.info(`\n${log.join('\n')}`)
})

// Each slider alone ------------------------------------------------------------------------------

const MOVES: [EngineInputId, number][] = [
  ['rodWithdrawal', 100],
  ['rodWithdrawal', 60],
  ['boronPpm', 1000],
  ['boronPpm', 1300],
  ['boronPpm', 790],
  ['coolantFlow', 110],
  ['coolantFlow', 92],
  ['inletTemperatureK', 300],
  ['inletTemperatureK', 322],
  ['load', 50],
  ['load', 20],
]

test.describe('each slider moved alone from the default steady state', () => {
  test('page readings follow the engine and move the right way', async ({ page }) => {
    await open(page)
    const base = engineSettled(defaults, 1)
    const failures: string[] = []
    for (const [input, display] of MOVES) {
      await reset(page)
      await setSpeed(page, 'Pause')
      const before = await readings(page)
      await setSlider(page, input, display)
      await setSpeed(page, '60x')
      await waitForSimS(page, 900)
      // Pause, let the readouts catch up, and run the engine in Node to the same simulated time, so
      // that slow decay heat after a shutdown is compared at the same moment.
      await setSpeed(page, 'Pause')
      await page.waitForTimeout(400)
      const atS = (await clockS(page)) + 0.5
      const shown = await readings(page)
      const ban = await banner(page)
      const inputs = { ...defaults, [input]: toEngine(display, sliderDef(input).unit) }
      const engine = engineSettled(inputs, atS)
      const sign = Math.sign(toEngine(display, sliderDef(input).unit) - (defaults[input] ?? 0))
      const row: string[] = []
      for (const s of SHOWN) {
        const pageText = shown[s.label]?.text ?? 'missing'
        const pageValue = parse(pageText)
        const engineValue = s.fromEngine(engine)
        const unit = 10 ** -s.decimals
        row.push(
          `${s.key} ${before[s.label]?.text} -> ${pageText} (engine ${engineValue.toFixed(s.decimals + 1)})`,
        )
        if (!(Math.abs(pageValue - engineValue) <= unit * 1.01 + unit / 2)) {
          failures.push(`${input}=${display}: ${s.label} shows ${pageText}, engine ${engineValue}`)
        }
        const dir = DIRECTIONS[input]?.[s.key]
        const engineChange = engineValue - s.fromEngine(base)
        if (dir && Math.abs(engineChange) >= 2 * unit) {
          const pageChange = pageValue - parse(before[s.label]?.text ?? 'NaN')
          if (!(pageChange * sign * dir > 0)) {
            failures.push(`${input}=${display}: ${s.label} moved ${pageChange} on the page`)
          }
        }
      }
      log.push(`${input} = ${display} at ${atS} s: banner ${ban.level}; ${row.join('; ')}`)
      // Inside the safe range there must be no trip.
      if (ban.level === 'scram') failures.push(`${input}=${display}: tripped: ${ban.text}`)
    }
    expect(failures).toEqual([])
  })
})

// Slider ends that trip, and the warnings on the way ---------------------------------------------

const MESSAGES = controls.limitMessages

test.describe('slider ends past the safe range trip on the right limit', () => {
  const TRIPS: [EngineInputId, 'min' | 'max', 'power' | 'coolant-flow'][] = [
    ['boronPpm', 'min', 'power'],
    ['inletTemperatureK', 'min', 'power'],
    ['load', 'max', 'power'],
    ['coolantFlow', 'min', 'coolant-flow'],
  ]
  test('banner names the cause, SCRAM button shows the state, reset clears it', async ({
    page,
  }) => {
    await open(page)
    const failures: string[] = []
    for (const [input, end, cause] of TRIPS) {
      await reset(page)
      await setSpeed(page, '1x')
      const def = sliderDef(input)
      const seen = new Set<string>()
      await setSlider(page, input, def[end])
      const started = Date.now()
      let last = { level: '', text: '' }
      // Watch the banner at 1x until the trip, so the amber and red steps can be seen.
      while (Date.now() - started < 240_000) {
        last = await banner(page)
        seen.add(`${last.level}: ${last.text}`)
        if (last.level === 'scram') break
        await page.waitForTimeout(100)
      }
      const want = MESSAGES[cause]
      const scramButton = await page
        .getByRole('button', { name: /^(SCRAM|Shut down)/ })
        .textContent()
      log.push(
        `${input} at ${end} (${def[end]}): seen ${[...seen].join(' | ')}; button "${scramButton}"`,
      )
      if (last.level !== 'scram' || !last.text.includes(want?.scram ?? '???')) {
        failures.push(`${input} ${end}: banner "${last.text}", want "${want?.scram}"`)
      }
      const levels = [...seen].map((s) => s.split(':')[0])
      if (!levels.includes('amber') && !levels.includes('red')) {
        failures.push(`${input} ${end}: no warning before the trip (${[...seen].join(' | ')})`)
      }
      if (!scramButton?.includes('Shut down'))
        failures.push(`${input}: SCRAM button "${scramButton}"`)
      await reset(page)
      await setSpeed(page, '10x')
      await page.waitForTimeout(1500)
      const after = await banner(page)
      const value = await sliderInput(page, input).inputValue()
      if (after.level !== 'normal' || Number(value) !== def.default) {
        failures.push(`${input}: after reset banner "${after.text}", slider ${value}`)
      }
    }
    expect(failures).toEqual([])
  })
})

test.describe('low coolant flow: amber, back to normal, red, automatic SCRAM, reset', () => {
  test('the coolant flow sequence', async ({ page }) => {
    await open(page)
    const msgs = MESSAGES['coolant-flow']
    const flowLabel = readoutDef('coolantFlow').label
    const levelOf = async () => (await readings(page))[flowLabel]?.level
    await reset(page)
    await setSpeed(page, '10x')

    await setSlider(page, 'coolantFlow', 94)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 60_000 })
      .toContain(msgs?.amber ?? '???')
    await expect.poll(levelOf).toBe('amber')
    log.push(`flow 94%: ${(await banner(page)).text}; readout ${await levelOf()}`)

    await setSlider(page, 'coolantFlow', 100)
    await expect.poll(async () => (await banner(page)).level, { timeout: 60_000 }).toBe('normal')
    await expect.poll(levelOf).toBe('normal')
    log.push(`flow back to 100%: ${(await banner(page)).text}`)

    await setSlider(page, 'coolantFlow', 89)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 60_000 })
      .toContain(msgs?.red ?? '???')
    await expect.poll(levelOf).toBe('red')
    log.push(`flow 89%: ${(await banner(page)).text}; readout ${await levelOf()}`)

    await setSlider(page, 'coolantFlow', 86)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 60_000 })
      .toContain(msgs?.scram ?? '???')
    log.push(`flow 86%: ${(await banner(page)).text}`)

    await reset(page)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 30_000 })
      .toContain(STATUS_NORMAL)
    await expect(sliderInput(page, 'coolantFlow')).toHaveValue('100')
  })
})

// SCRAM, reset and the "now" marks --------------------------------------------------------------

test.describe('SCRAM and reset from the page', () => {
  test('manual SCRAM: banner, button, rods now mark, power under 10%, decay heat; reset', async ({
    page,
  }) => {
    await open(page)
    await reset(page)
    await setSpeed(page, '1x')
    await page.waitForTimeout(1000)
    await page.getByRole('button', { name: /^SCRAM/ }).click()
    const t0 = await clockS(page)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 10_000 })
      .toContain(STATUS_MANUAL)
    await expect(page.getByRole('button', { name: /^Shut down/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    // The rods slider stays at 88 while the real rods drop: the now mark shows them.
    await expect.poll(() => nowMark(page, 'rodWithdrawal'), { timeout: 10_000 }).toMatch(/^now \d/)
    await expect(sliderInput(page, 'rodWithdrawal')).toHaveValue('88')
    await waitForSimS(page, t0 + 5)
    const r = await readings(page)
    const power = parse(r[readoutDef('thermalPowerFraction').label]?.text ?? 'NaN')
    const decay = r[readoutDef('decayHeat').label]?.text
    const mark = await nowMark(page, 'rodWithdrawal')
    log.push(`manual SCRAM +5 s: power ${power}%, decay heat ${decay} MWt, rods mark "${mark}"`)
    expect(power).toBeLessThan(10)
    expect(parse(mark.replace('now ', ''))).toBeLessThan(1)
    expect(await page.getByText('After the shutdown').count()).toBeGreaterThan(0)

    await reset(page)
    await expect
      .poll(async () => (await banner(page)).text, { timeout: 30_000 })
      .toContain(STATUS_NORMAL)
    await expect(page.getByRole('button', { name: /^SCRAM/ })).toBeVisible()
    await page.waitForTimeout(1000)
    const after = parse(
      (await readings(page))[readoutDef('thermalPowerFraction').label]?.text ?? 'NaN',
    )
    log.push(`after reset: power ${after}%`)
    expect(Math.abs(after - 100)).toBeLessThan(0.5)
  })
})

test.describe('"now" marks follow the engine where it lags the slider', () => {
  test('boron, inlet, load and coolant flow', async ({ page }) => {
    await open(page)
    // Rates from the 2.1 data, in display units per second of simulated time.
    const rates = physics.inputRatesPerS ?? {}
    const cases: [EngineInputId, number, number][] = [
      ['boronPpm', 1300, rates.boronPpm ?? NaN],
      ['inletTemperatureK', 322, rates.inletTemperatureK ?? NaN],
      ['load', 20, (rates.load ?? NaN) * 100],
    ]
    const failures: string[] = []
    for (const [input, target, rate] of cases) {
      await reset(page)
      await setSpeed(page, 'Pause')
      const def = sliderDef(input)
      await setSlider(page, input, target)
      await setSpeed(page, '1x')
      await page.waitForTimeout(3000)
      await setSpeed(page, 'Pause')
      await page.waitForTimeout(400)
      const t = await clockS(page)
      const mark = await nowMark(page, input)
      const shown = parse(mark.replace('now ', ''))
      const expected = def.default + Math.sign(target - def.default) * rate * t
      log.push(
        `${input} -> ${target}: after ${t} s mark "${mark}", expected about ${expected.toFixed(1)}`,
      )
      // The clock shows whole seconds, so allow one second of movement plus one slider step.
      if (!(Math.abs(shown - expected) <= rate * 1.01 + def.step)) {
        failures.push(`${input}: mark "${mark}" at ${t} s, expected about ${expected}`)
      }
    }
    // Coolant flow: the mark shows the real core flow while the pumps run down.
    await reset(page)
    await setSpeed(page, 'Pause')
    await setSlider(page, 'coolantFlow', 92)
    await setSpeed(page, '1x')
    await page.waitForTimeout(3000)
    await setSpeed(page, 'Pause')
    await page.waitForTimeout(400)
    const flowMark = await nowMark(page, 'coolantFlow')
    const flowShown = parse((await readings(page))[readoutDef('coolantFlow').label]?.text ?? 'NaN')
    log.push(`coolantFlow -> 92: mark "${flowMark}", core flow reading ${flowShown}%`)
    const flowValue = parse(flowMark.replace('now ', ''))
    if (!(flowValue > 92 && flowValue < 100)) failures.push(`flow mark "${flowMark}"`)
    if (!(Math.abs(flowValue - flowShown) <= 1)) {
      failures.push(`flow mark ${flowValue} does not match the core flow reading ${flowShown}`)
    }
    expect(failures).toEqual([])
  })
})
