/**
 * Step 2.2: the PWR 3D scene (vessel, core, fuel assemblies, control rods) on #/reactor/pwr.
 * Tested against the step 2.2 criteria in ROADMAP.md and sections 1, 4 and 5 of docs/SPEC.md.
 * The shot list and what each shot is judged on are in reviews/2.2-visual-reviewer-plan.md.
 *
 * Most tests need the scene on the page, which takes step 2.2 and the 2.5 part A page wiring.
 * Until then they are marked fixme. Turn them on with flags, without editing this file:
 *   PWR_SCENE=1          the PWR scene shows in the canvas area of the reactor page
 *   PWR_VIEW_TOGGLES=1   the "low graphics" and "show labels" switches from step 2.5 are on the page
 *
 * How it measures:
 * - Draw calls and triangles come from [data-testid="render-stats"], which reads renderer.info, as
 *   on /dev/kit. The page must have that element. It may also give data-geometries and
 *   data-textures from renderer.info.memory, and then the leak test checks those too.
 * - The leak test also counts live WebGL objects in the browser (support/gl.ts). It only counts.
 * - Pictures are screenshots of the canvas box only, made smaller. Anything drawn on top of the
 *   canvas (heading, buttons, labels, the sheet) is masked out. Positions are shares of the canvas
 *   box, never of the window.
 * - Idle movement (the glow shimmer and the first camera move) would change every picture, so the
 *   tests that compare pictures use the system setting for reduced motion, unless they say not.
 * - Waits are in simulated time, read from the clock in the panel. Each frame counts at most 100 ms
 *   (MAX_FRAME_MS in src/app/simulationLoop.ts), so when software drawing is slow the simulation runs
 *   slower than real time. The real time SCRAM test only runs when the simulation keeps up.
 * - WebGL is drawn in software here. No test measures a frame rate, and none may be added.
 */
import { join } from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { content } from '../../src/data/reactors/pwr/content'
import { physics } from '../../src/data/reactors/pwr/physics'
import { STAGE_TEXT } from '../../src/scenes/shared/stageText'
import { countGlObjects, liveGl, type LiveGl } from './support/gl'
import {
  average,
  changed,
  changedBand,
  edgeShare,
  extentText,
  glow,
  isGlowBlue,
  modelExtent,
  type Picture,
  pictureFrom,
  type Rect,
  share,
  warmShare,
} from './support/picture'
import { boxOnScreen, open, SHOTS_DIR, sidewaysProblems, watchProblems } from './support/page'

// Pictures and readings are slow in software drawing. The full PWR scene takes 2 to 3 s for each
// frame at 1440 x 900 in software (0.6 s at phone size), and a 300 s run at 60x needs about 50
// frames, so the desktop tests need much more time than the phone ones. Only time limits are longer;
// no check is looser.
test.describe.configure({ timeout: 1_200_000 })

const SCENE = process.env.PWR_SCENE === '1'
const TOGGLES = process.env.PWR_VIEW_TOGGLES === '1'
const NEEDS_SCENE = 'Needs the PWR scene on the page (2.2 and 2.5 part A). Run with PWR_SCENE=1.'
const NEEDS_TOGGLES =
  'Needs the low graphics and show labels switches (2.5). Run with PWR_VIEW_TOGGLES=1.'
/** Name prefix for the shots, for example SHOT_STEP=2.2-r1 in a fix round. */
const SHOT_STEP = process.env.SHOT_STEP ?? '2.2'

// ---------------------------------------------------------------------------------------------
// Names on the page. Change these to match the page, not the tests below.
// ---------------------------------------------------------------------------------------------
const NAMES = {
  panel: 'Controls',
  scram: 'SCRAM',
  shutDown: /shut down/i,
  reset: /reset to normal/i,
  rods: /control rods withdrawn/i,
  load: /turbine load/i,
  power: 'Power level',
  clock: 'Simulated time',
  lowGraphics: /low graphics/i,
  labels: /labels/i,
  parts: 'Parts',
  partsList: 'Parts of the model',
  homeLink: /reactor explorer/i,
  /** Shown in the canvas area of a reactor that has no scene yet. */
  placeholder: /3d model comes/i,
}
// ---------------------------------------------------------------------------------------------

/** From the 2.2 criteria. The scene is the only thing on the page that draws in 3D in this step. */
const PART_BUDGET = { calls: 48, triangles: 160_000 } as const
/** Part ids that this step must label. The full list is in the 2.8 criteria. */
const REQUIRED_PARTS = ['vessel', 'core', 'control-rods'] as const
const PLANNED_PARTS = [
  ...REQUIRED_PARTS,
  'pressurizer',
  'coolant-pump',
  'steam-generator',
  'turbine',
  'generator',
  'condenser',
]
/** Time for a SCRAM to put every rod in, from the reactor data. */
const SCRAM_S = physics.rods.scramTimeS
/**
 * Allowed on top of the SCRAM time: the engine takes the command on its next step, the scene draws
 * it on its next frame, and frames are slow in software drawing.
 */
const SCRAM_SLACK_S = 1

// ---------------------------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------------------------

/** The 3D canvas. Trend charts are canvases too, so look inside the stage's picture. */
function stageCanvas(page: Page): Locator {
  return page.locator('[role="img"] canvas').first()
}

function panel(page: Page): Locator {
  return page.getByRole('complementary', { name: NAMES.panel })
}

function sheetButton(page: Page): Locator {
  return panel(page).getByRole('button', { name: NAMES.panel, exact: true })
}

interface Stats {
  readonly calls: number
  readonly triangles: number
  /** From renderer.info.memory, when the page gives them. */
  readonly geometries?: number
  readonly textures?: number
}

async function readStats(page: Page): Promise<Stats> {
  const data = await page
    .getByTestId('render-stats')
    .evaluate((element) => ({ ...(element as HTMLElement).dataset }))
  const optional = (value: string | undefined) => (value === undefined ? undefined : Number(value))
  return {
    calls: Number(data.drawCalls),
    triangles: Number(data.triangles),
    geometries: optional(data.geometries),
    textures: optional(data.textures),
  }
}

/** Collects problems, and also any request to another site, which the spec does not allow. */
function watchAll(page: Page): string[] {
  const problems = watchProblems(page)
  page.on('request', (request) => {
    const url = new URL(request.url())
    const own = new URL(test.info().project.use.baseURL!).host
    if (url.protocol.startsWith('http') && url.host !== own) {
      problems.push(`other site: ${request.url()}`)
    }
  })
  return problems
}

/** Waits until the scene draws whole frames. */
async function waitForScene(page: Page): Promise<void> {
  await expect(stageCanvas(page)).toBeVisible({ timeout: 60_000 })
  await expect
    .poll(async () => (await readStats(page)).calls, { timeout: 90_000 })
    .toBeGreaterThan(0)
}

interface OpenOptions {
  readonly reducedMotion?: boolean
}

/** Opens the PWR page, waits for the scene, and waits for the picture to stop changing. */
async function openPwr(page: Page, { reducedMotion = true }: OpenOptions = {}): Promise<string[]> {
  if (reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' })
  const problems = watchAll(page)
  await open(page, '/reactor/pwr')
  await waitForScene(page)
  await page.evaluate(() => document.fonts.ready)
  if (reducedMotion) await settle(page)
  else await page.waitForTimeout(4_000)
  return problems
}

/** On the phone the controls are in a sheet. Open it, and leave it open for the whole test. */
async function openControls(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile && (await sheetButton(page).getAttribute('aria-expanded')) !== 'true') {
    await sheetButton(page).click()
    await expect(sheetButton(page)).toHaveAttribute('aria-expanded', 'true')
    await page.waitForTimeout(600)
  }
  await expect(panel(page).getByText('Thermal power').first()).toBeVisible()
}

async function setSpeed(page: Page, label: 'Pause' | '1x' | '10x' | '60x'): Promise<void> {
  const choice = panel(page).getByText(label, { exact: true })
  await choice.scrollIntoViewIfNeeded()
  await choice.click()
  await expect(panel(page).getByRole('radio', { name: new RegExp(`^${label}`) })).toBeChecked()
}

async function setSlider(page: Page, name: RegExp, value: number): Promise<void> {
  const slider = panel(page).getByRole('slider', { name })
  await slider.scrollIntoViewIfNeeded()
  await slider.fill(String(value))
  await expect(slider).toHaveValue(String(value))
}

async function scram(page: Page): Promise<void> {
  await panel(page).getByRole('button', { name: NAMES.scram, exact: true }).click()
}

async function reset(page: Page): Promise<void> {
  const button = panel(page).getByRole('button', { name: NAMES.reset })
  await button.scrollIntoViewIfNeeded()
  await button.click()
}

/** The "Power level" readout, in % of full power. */
async function powerPercent(page: Page): Promise<number> {
  const row = panel(page)
    .getByText(NAMES.power, { exact: true })
    .first()
    .locator('xpath=ancestor::*[contains(., "%")][1]')
  const text = await row.innerText()
  return parseFloat(text.replace(NAMES.power, '').match(/-?[\d.]+/)![0])
}

/** The simulated clock in the panel, in seconds. It shows whole seconds only. */
async function simTime(page: Page): Promise<number> {
  const text = await panel(page)
    .getByText(NAMES.clock, { exact: true })
    .first()
    .locator('xpath=following-sibling::*[1]')
    .innerText()
  return text
    .trim()
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)
}

/**
 * Wall time allowed for a wait in simulated time. Each frame counts at most 100 ms, so at 2 to 3 s
 * a frame (the desktop size in software) 60x runs at only about 2x. This is a time limit, not a check.
 */
const SIM_WAIT_MS = 1_800_000

/** Waits until `seconds` of simulated time have passed, then gives the power level. */
async function runFor(page: Page, seconds: number, limitMs = SIM_WAIT_MS): Promise<number> {
  const start = await simTime(page)
  await waitUntilSim(page, start + seconds, limitMs)
  return powerPercent(page)
}

async function waitUntilSim(page: Page, atLeastS: number, limitMs = SIM_WAIT_MS): Promise<void> {
  await expect
    .poll(() => simTime(page), { timeout: limitMs, intervals: [250] })
    .toBeGreaterThanOrEqual(atLeastS)
}

/** Simulated seconds per real second at the speed that is set. Below the speed when frames are slow. */
async function simRate(page: Page, wallS = 10): Promise<number> {
  const start = await simTime(page)
  await page.waitForTimeout(wallS * 1_000)
  return ((await simTime(page)) - start) / wallS
}

/** The switch for a view setting. A switch or a checkbox, anywhere on the page. */
function viewSwitch(page: Page, name: RegExp): Locator {
  return page.getByRole('switch', { name }).or(page.getByRole('checkbox', { name })).first()
}

async function setViewSwitch(page: Page, name: RegExp, on: boolean): Promise<void> {
  const control = viewSwitch(page, name)
  await control.scrollIntoViewIfNeeded()
  const checked = async () =>
    (await control.getAttribute('aria-checked')) === 'true' || (await control.isChecked())
  if ((await checked()) !== on) await control.click()
  // A click waits for the page to finish a slow software frame before React can answer.
  await expect.poll(checked, { timeout: 30_000 }).toBe(on)
}

/**
 * Takes three samples half a second apart and keeps the middle one, so that a frame that draws the
 * shadows again does not count.
 */
async function steadyStats(page: Page): Promise<Stats> {
  await page.waitForTimeout(1_500)
  const samples: Stats[] = []
  for (let i = 0; i < 3; i++) {
    samples.push(await readStats(page))
    await page.waitForTimeout(600)
  }
  return samples.sort((a, b) => a.calls - b.calls)[1]!
}

async function shoot(page: Page, name: string): Promise<void> {
  const path = join(SHOTS_DIR!, `${SHOT_STEP}-${name}-${test.info().project.name}.png`)
  await page.screenshot({ path, timeout: 120_000 })
}

function note(text: string): void {
  test.info().annotations.push({ type: 'measured', description: text })
  console.log(`[${test.info().project.name}] ${test.info().title}: ${text}`)
}

// ---------------------------------------------------------------------------------------------
// Pictures of the canvas
// ---------------------------------------------------------------------------------------------

/** Wide enough to compare pictures. Finding the model's edges uses `DETAIL_WIDTH`. */
const PICTURE_WIDTH = 240
const DETAIL_WIDTH = 480
/** As wide as the canvas: `picture` never makes a picture wider than the canvas. */
const FULL_WIDTH = Number.POSITIVE_INFINITY
/**
 * Smallest group of cells that counts as part of the model. Set in the 2.2 check: on the phone the
 * floor rings are close together and form groups of up to a few cells, which made the floor count
 * as model. The vessel and its rod drives form one large group, so 20 keeps them and drops the rings.
 */
const MODEL_MIN_CELLS = 20

/** Every element drawn over the canvas that shows something: text, a picture, a fill or a blur. */
async function coversOf(page: Page): Promise<Rect[]> {
  return stageCanvas(page).evaluate((canvas) => {
    const area = canvas.getBoundingClientRect()
    const found: { x: number; y: number; width: number; height: number }[] = []
    for (const element of document.body.querySelectorAll('*')) {
      if (element === canvas || element.contains(canvas) || canvas.contains(element)) continue
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      const box = element.getBoundingClientRect()
      if (box.width < 1 || box.height < 1) continue
      if (box.right <= area.left || box.left >= area.right) continue
      if (box.bottom <= area.top || box.top >= area.bottom) continue
      const style = getComputedStyle(element)
      const ownText = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      )
      const shows =
        ownText ||
        element instanceof SVGSVGElement ||
        element instanceof HTMLButtonElement ||
        element instanceof HTMLImageElement ||
        element instanceof HTMLCanvasElement ||
        style.backgroundImage !== 'none' ||
        style.backdropFilter !== 'none' ||
        !/rgba\(.*,\s*0\)|transparent/.test(style.backgroundColor)
      if (shows) found.push({ x: box.x, y: box.y, width: box.width, height: box.height })
    }
    return found
  })
}

/**
 * A small copy of what the canvas shows now. Pass `covers` from `coversOf` to save time when the
 * page does not change around the canvas, as in a series of pictures.
 */
async function picture(
  page: Page,
  covers?: readonly Rect[],
  width = PICTURE_WIDTH,
): Promise<Picture> {
  const onScreen = await boxOnScreen(page, stageCanvas(page))
  if (onScreen.width < 20 || onScreen.height < 20) throw new Error('The canvas is not on screen')
  const box = { x: onScreen.left, y: onScreen.top, width: onScreen.width, height: onScreen.height }
  const over = covers ?? (await coversOf(page))
  const image = await page.screenshot({ clip: box, timeout: 120_000 })
  // Never make a picture wider than the canvas: copying pixels would thicken thin lines.
  const result = pictureFrom(image, box, over, Math.min(width, Math.round(box.width)))
  // A picture that is mostly masked would make every comparison pass, so stop here instead.
  const hidden = result.masked.filter(Boolean).length / result.masked.length
  if (hidden > 0.6) throw new Error(`${share(hidden)} of the canvas is covered by page elements`)
  return result
}

/** Waits until the picture stops changing, or for `limitMs` when it never does. */
async function settle(page: Page, limitMs = 20_000): Promise<Picture> {
  const covers = await coversOf(page)
  const end = Date.now() + limitMs
  let last = await picture(page, covers)
  while (Date.now() < end) {
    await page.waitForTimeout(400)
    const next = await picture(page, covers)
    const still = changed(last, next) < 0.001
    last = next
    if (still) break
  }
  return last
}

/** A timed series of pictures, for the SCRAM. Times are ms since `start`. */
interface Frame {
  /** When the screenshot was asked for. The picture is from this moment or later. */
  readonly askedMs: number
  readonly image: Picture
}

async function series(
  page: Page,
  start: number,
  untilMs: number,
  covers: readonly Rect[],
): Promise<Frame[]> {
  const frames: Frame[] = []
  while (Date.now() - start < untilMs) {
    const askedMs = Date.now() - start
    frames.push({ askedMs, image: await picture(page, covers) })
  }
  return frames
}

/**
 * The SCRAM check. Rods moving give big, sudden changes between two pictures in a row. Slow fades
 * (glow, fuel cooling) give small ones. Returns the times of every big change, and the latest moment
 * when a change was certainly still happening: the start of the picture before it.
 */
function bigChanges(frames: readonly Frame[], threshold: number, minShare: number) {
  const times: number[] = []
  let certainlyLateMs = -Infinity
  for (let i = 1; i < frames.length; i++) {
    const amount = changed(frames[i - 1]!.image, frames[i]!.image, threshold)
    if (amount > minShare) {
      times.push(frames[i]!.askedMs)
      certainlyLateMs = frames[i - 1]!.askedMs
    }
  }
  return { times, certainlyLateMs }
}

// ---------------------------------------------------------------------------------------------
// Tests that hold before the scene lands
// ---------------------------------------------------------------------------------------------

test('the PWR page loads with no console errors and no failed requests', async ({ page }) => {
  const problems = watchAll(page)
  await open(page, '/reactor/pwr')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(panel(page)).toBeAttached()
  await page.waitForTimeout(3_000)
  expect(problems).toEqual([])
})

test('the data gives a SCRAM time that the scene can be held to', () => {
  expect(Number.isFinite(SCRAM_S)).toBe(true)
  expect(SCRAM_S).toBeGreaterThan(0)
  expect(SCRAM_S, 'a SCRAM is a few seconds at most').toBeLessThanOrEqual(5)
})

// ---------------------------------------------------------------------------------------------
// Criterion 1: the scene is registered for pwr, lazy loaded, and shows on the PWR page
// ---------------------------------------------------------------------------------------------

test.describe('1. registered, lazy loaded and on the page', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('the PWR page draws a 3D canvas in the stage, not the placeholder', async ({ page }) => {
    const problems = await openPwr(page, { reducedMotion: false })
    await expect(page.getByText(NAMES.placeholder)).toHaveCount(0)
    const kind = await stageCanvas(page).evaluate((canvas) => {
      // three.js has the context already, so this returns it and makes nothing new.
      const element = canvas as HTMLCanvasElement
      return element.getContext('webgl2')
        ? 'webgl2'
        : element.getContext('webgl')
          ? 'webgl'
          : 'none'
    })
    expect(kind).not.toBe('none')
    const stats = await readStats(page)
    expect(stats.calls).toBeGreaterThan(0)
    expect(stats.triangles).toBeGreaterThan(1_000)
    expect(problems).toEqual([])
  })

  test('the scene code loads only when the PWR page opens', async ({ page }) => {
    const problems = watchAll(page)
    const scripts: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname)
    })
    // A reactor with no scene shows the placeholder and must not fetch the PWR scene.
    await open(page, '/reactor/bwr')
    await expect(page.getByText(NAMES.placeholder)).toBeVisible()
    await expect(stageCanvas(page)).toHaveCount(0)
    await page.waitForTimeout(2_000)
    const before = [...scripts]
    await page.evaluate(() => {
      window.location.hash = '#/reactor/pwr'
    })
    await waitForScene(page)
    const added = scripts.filter((path) => !before.includes(path))
    note(`scripts on the BWR page: ${before.length}; added for the PWR scene: ${added.join(', ')}`)
    expect(added.length, 'a separate chunk is fetched for the scene').toBeGreaterThan(0)
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 2: a tall vessel, cut away, with a core of square assemblies and rod drives on the head
// ---------------------------------------------------------------------------------------------

test.describe('2. vessel, cutaway and core', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('a tall model with a glowing core that can be seen through the cut', async ({ page }) => {
    const problems = await openPwr(page)
    const image = await picture(page, undefined, DETAIL_WIDTH)
    const extent = modelExtent(image, MODEL_MIN_CELLS)
    const glowShare = average(image, (r, g, b) => (isGlowBlue(r, g, b) ? 1 : 0))
    note(`model: ${extentText(extent)}; edges ${share(edgeShare(image))}; glow ${share(glowShare)}`)
    expect(edgeShare(image), 'detail: share of pixels on an edge').toBeGreaterThan(0.01)
    expect(extent, 'a model is drawn').not.toBeNull()
    const tall = (extent!.bottom - extent!.top) * image.box.height
    const wide = (extent!.right - extent!.left) * image.box.width
    expect(tall, 'the vessel is taller than it is wide').toBeGreaterThan(wide * 1.1)
    expect(glowShare, 'the glowing core can be seen').toBeGreaterThan(0.005)
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 3: rods follow the engine, and drop in the SCRAM time
// ---------------------------------------------------------------------------------------------

test.describe('3. control rods', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('the rods follow the rod slider, and come back with it', async ({ page, isMobile }) => {
    const problems = await openPwr(page)
    await openControls(page, isMobile)
    await setSpeed(page, '60x')
    const covers = await coversOf(page)
    const start = await picture(page, covers)
    await setSlider(page, NAMES.rods, 40)
    const lowPower = await runFor(page, 300)
    const moved = await settle(page)
    await setSlider(page, NAMES.rods, 70)
    const backPower = await runFor(page, 600)
    const back = await settle(page)
    const out = changed(start, moved)
    const returned = changed(start, back)
    note(
      `70 to 40%: ${share(out)} changed at ${lowPower}% power, rows ${JSON.stringify(changedBand(start, moved))}; back to 70%: ${share(returned)} at ${backPower}% power`,
    )
    expect(out, 'the picture changes when the rods go in').toBeGreaterThan(0.01)
    expect(returned, 'the picture comes back with the rods').toBeLessThan(out / 2)
    expect(problems).toEqual([])
  })

  for (const motion of ['reduced', 'normal'] as const) {
    test(`after a SCRAM the rods are fully in within the SCRAM time of simulated time (${motion} motion)`, async ({
      page,
      isMobile,
    }) => {
      const problems = await openPwr(page, { reducedMotion: motion === 'reduced' })
      await openControls(page, isMobile)
      expect(await powerPercent(page)).toBeGreaterThan(90)
      // The glow shimmer moves a little in normal motion, so only bigger steps count there.
      const threshold = motion === 'reduced' ? 40 : 48
      await setSpeed(page, 'Pause')
      const covers = await coversOf(page)
      const before = await picture(page, covers)
      // Paused, the engine takes the SCRAM at once but moves nothing. The clock shows whole seconds,
      // so the SCRAM came at least at `shownAtScram` and less than a second after it.
      const shownAtScram = await simTime(page)
      await scram(page)
      await expect(panel(page).getByRole('button', { name: NAMES.shutDown })).toBeVisible()
      await page.waitForTimeout(1_500)
      const paused = await picture(page, covers)

      await setSpeed(page, '1x')
      await waitUntilSim(page, shownAtScram + Math.ceil(SCRAM_S) + 2)
      await setSpeed(page, 'Pause')
      const firstAt = await simTime(page)
      await page.waitForTimeout(1_500)
      const done = await picture(page, covers)

      await setSpeed(page, '1x')
      await waitUntilSim(page, firstAt + 3)
      await setSpeed(page, 'Pause')
      const secondAt = await simTime(page)
      await page.waitForTimeout(1_500)
      const later = await picture(page, covers)

      note(
        `SCRAM at ${shownAtScram} s; while paused ${share(changed(before, paused, threshold))}; at ${firstAt} s, against before ${share(changed(before, done))}; ${firstAt} s to ${secondAt} s ${share(changed(done, later, threshold))}`,
      )
      expect(
        changed(before, paused, threshold),
        'the rods follow the engine, so nothing drops while it is paused',
      ).toBeLessThan(0.002)
      expect(changed(before, done), 'the SCRAM changed the picture').toBeGreaterThan(0.01)
      expect(
        changed(done, later, threshold),
        `more than ${SCRAM_S} s after the SCRAM the rods no longer move`,
      ).toBeLessThan(0.002)
      expect(problems).toEqual([])
    })
  }

  test('in real time the rods are seen to drop within the SCRAM time', async ({
    page,
    isMobile,
  }) => {
    const problems = await openPwr(page)
    await openControls(page, isMobile)
    if (TOGGLES) {
      await setViewSwitch(page, NAMES.lowGraphics, true)
      await settle(page)
    }
    const rate = await simRate(page)
    note(`simulated seconds per real second at 1x: ${rate.toFixed(2)}`)
    test.skip(rate < 0.85, `Frames are too slow for a real time check (${rate.toFixed(2)}x)`)
    expect(await powerPercent(page)).toBeGreaterThan(90)
    const covers = await coversOf(page)
    const before = await picture(page, covers)
    await scram(page)
    const start = Date.now()
    const frames = await series(page, start, (SCRAM_S + 5) * 1_000, covers)
    const big = bigChanges(frames, 40, 0.002)
    const last = frames.at(-1)!.image
    note(
      `${frames.length} pictures, every ${Math.round(frames.at(-1)!.askedMs / frames.length)} ms; big changes at ${big.times.join(', ')} ms; certainly moving until ${big.certainlyLateMs} ms; before to after ${share(changed(before, last))}`,
    )
    expect(changed(before, last), 'the SCRAM changed the picture').toBeGreaterThan(0.01)
    expect(big.times.length, 'something moved after the SCRAM').toBeGreaterThan(0)
    expect(
      big.certainlyLateMs / 1_000,
      `still moving after ${SCRAM_S} s plus ${SCRAM_SLACK_S} s`,
    ).toBeLessThanOrEqual(SCRAM_S + SCRAM_SLACK_S)
    expect(problems).toEqual([])
  })

  test('reset after a SCRAM brings the rods and the glow back', async ({ page, isMobile }) => {
    const problems = await openPwr(page)
    await openControls(page, isMobile)
    const covers = await coversOf(page)
    const start = await picture(page, covers)
    await scram(page)
    await runFor(page, Math.ceil(SCRAM_S) + 3)
    const down = await picture(page, covers)
    await reset(page)
    await expect.poll(() => powerPercent(page), { timeout: 60_000 }).toBeGreaterThan(95)
    const back = await settle(page)
    note(
      `after SCRAM ${share(changed(start, down))} changed; after reset ${share(changed(start, back))}`,
    )
    expect(changed(start, down)).toBeGreaterThan(0.01)
    expect(changed(start, back), 'reset gives the first picture again').toBeLessThan(0.005)
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 4: the glow follows thermal power in Cherenkov blue, and heat colours follow temperature
// ---------------------------------------------------------------------------------------------

test.describe('4. glow and heat colours', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('the core glow follows power, and fades after a SCRAM', async ({ page, isMobile }) => {
    // Waits 30 minutes of simulated time, which can take more than 20 minutes at the desktop size.
    test.setTimeout(2_700_000)
    const problems = await openPwr(page)
    await openControls(page, isMobile)
    const fullPower = await powerPercent(page)
    const covers = await coversOf(page)
    const full = glow(await picture(page, covers))

    await setSpeed(page, '60x')
    await setSlider(page, NAMES.load, 50)
    const lowerPower = await runFor(page, 600)
    const lower = glow(await settle(page))

    await setSpeed(page, '1x')
    await scram(page)
    await runFor(page, 6)
    const afterScram = glow(await picture(page, covers))
    await setSpeed(page, '60x')
    await runFor(page, 1_200)
    const late = glow(await picture(page, covers))

    note(
      `glow at ${fullPower}%: ${full.toFixed(2)}; at ${lowerPower}%: ${lower.toFixed(2)}; 6 s after SCRAM: ${afterScram.toFixed(2)}; 20 min later: ${late.toFixed(2)}`,
    )
    expect(full, 'the core glows Cherenkov blue at full power').toBeGreaterThan(0.5)
    expect(lowerPower, 'a lower load lowers power').toBeLessThan(fullPower - 15)
    expect(lower, 'less power, less glow').toBeLessThan(full * 0.92)
    expect(afterScram, 'the glow fades after a SCRAM').toBeLessThan(lower * 0.6)
    expect(late, 'and keeps fading or stays low').toBeLessThanOrEqual(afterScram * 1.05 + 0.05)
    expect(late).toBeLessThan(full * 0.25)
    expect(problems).toEqual([])
  })

  test('fuel and coolant show warmer heat colours when hot', async ({ page, isMobile }) => {
    const problems = await openPwr(page)
    await openControls(page, isMobile)
    const covers = await coversOf(page)
    // The warm parts are thin (the cut edge of the vessel lining and a haze on the fuel), so use
    // pictures at the full size of the canvas. Smaller pictures blend them into the dark around them.
    const hot = await picture(page, covers, FULL_WIDTH)
    await scram(page)
    await setSpeed(page, '60x')
    // Fuel and water fall to near the inlet temperature within minutes of a SCRAM.
    await runFor(page, 900)
    await settle(page)
    const cold = await picture(page, covers, FULL_WIDTH)
    note(`warm pixels hot ${share(warmShare(hot))}, cold ${share(warmShare(cold))}`)
    expect(warmShare(hot), 'hot parts are warmer on the heat scale').toBeGreaterThan(
      warmShare(cold) + 0.0002,
    )
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 5: low graphics, labels, reduced motion and the part ids
// ---------------------------------------------------------------------------------------------

test.describe('5. view settings, reduced motion and part ids', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('with reduced motion nothing moves while the plant is steady', async ({ page }) => {
    const problems = await openPwr(page)
    const covers = await coversOf(page)
    const first = await picture(page, covers)
    await page.waitForTimeout(3_000)
    const later = await picture(page, covers)
    note(`changed over 3 s: ${share(changed(first, later))}`)
    expect(changed(first, later)).toBeLessThan(0.001)
    expect(problems).toEqual([])
  })

  test('the parts list names the vessel, core and control rods with the content ids', async ({
    page,
  }) => {
    const problems = await openPwr(page)
    const toggle = page.getByRole('button', { name: NAMES.parts, exact: true })
    await toggle.click()
    const listId = (await toggle.getAttribute('aria-controls'))!
    const items = page.getByRole('list', { name: NAMES.partsList }).getByRole('button')
    const parts = await items.evaluateAll(
      (buttons, prefix) =>
        buttons.map((button) => ({
          id: button.getAttribute('aria-describedby')!.slice(prefix.length + 1),
          name: button.textContent!.trim(),
        })),
      listId,
    )
    note(parts.map((part) => `${part.id} "${part.name}"`).join(', '))
    const ids = parts.map((part) => part.id)
    // The scene labels a part only when the content names it (step 2.8 adds the vessel and the rods).
    // Every required part that the content names must be in the list. Parts the content does not
    // name yet are noted, and checked in the scene code instead.
    const written = new Set(content.components.map((part) => part.id))
    const notYet = REQUIRED_PARTS.filter((id) => !written.has(id))
    if (notYet.length > 0) note(`not in the content yet, so not labelled: ${notYet.join(', ')}`)
    for (const id of REQUIRED_PARTS) {
      if (written.has(id)) expect(ids, `labels ${id}`).toContain(id)
    }
    expect(ids.length, 'at least one labelled part').toBeGreaterThan(0)
    const known = new Set([...content.components.map((part) => part.id), ...PLANNED_PARTS])
    for (const id of ids) expect(known.has(id), `${id} is a content id`).toBe(true)
    for (const part of parts) {
      const written = content.components.find((entry) => entry.id === part.id)
      if (written) expect(part.name, `name of ${part.id}`).toBe(written.label)
    }
    expect(problems).toEqual([])
  })

  test.describe('switches', () => {
    test.fixme(!TOGGLES, NEEDS_TOGGLES)

    test('low graphics turns off the effects, still draws, and frees what it made', async ({
      page,
      isMobile,
    }) => {
      await countGlObjects(page)
      const problems = await openPwr(page)
      await openControls(page, isMobile)
      await setViewSwitch(page, NAMES.lowGraphics, false)
      const full = await steadyStats(page)
      const fullGl = await liveGl(page)
      let low: Stats | undefined
      const cycle = async (): Promise<LiveGl> => {
        await setViewSwitch(page, NAMES.lowGraphics, true)
        await expect
          .poll(async () => (await readStats(page)).calls, { timeout: 30_000 })
          .toBeLessThan(full.calls - 5)
        low ??= await steadyStats(page)
        expect(edgeShare(await settle(page)), 'still drawn').toBeGreaterThan(0.01)
        await setViewSwitch(page, NAMES.lowGraphics, false)
        await expect
          .poll(async () => (await readStats(page)).calls, { timeout: 30_000 })
          .toBeGreaterThanOrEqual(full.calls)
        await page.waitForTimeout(2_000)
        return liveGl(page)
      }
      const first = await cycle()
      const second = await cycle()
      note(
        `full ${full.calls} calls, ${full.triangles} triangles; low ${low!.calls} calls, ${low!.triangles} triangles; GL before ${JSON.stringify(fullGl)}, after one cycle ${JSON.stringify(first)}, after two ${JSON.stringify(second)}`,
      )
      // three.js keeps the shader it built for each setting, so the first time low graphics is used
      // adds programs (and their vertex arrays) once. Changed in the 2.2 check, where the desktop
      // showed 27 to 44 programs after the first cycle. Memory must come back at once, and nothing may
      // grow on later cycles.
      const memory = ({ buffers, textures, framebuffers, renderbuffers }: LiveGl) => ({
        buffers,
        textures,
        framebuffers,
        renderbuffers,
      })
      expect(memory(first), 'turning low graphics on and off again frees its memory').toEqual(
        memory(fullGl),
      )
      expect(second, 'a second cycle adds nothing').toEqual(first)
      expect(problems).toEqual([])
    })

    test('show labels off stops the hover labels, and on brings them back', async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'Hover needs a mouse')
      const problems = await openPwr(page)
      await setViewSwitch(page, NAMES.labels, true)
      const core = content.components.find((part) => part.id === 'core')?.label ?? 'Core'
      const spot = await findLabel(page, core)
      expect(spot, `a hover somewhere on the middle line shows "${core}"`).not.toBeNull()

      await setViewSwitch(page, NAMES.labels, false)
      await page.mouse.move(0, 0)
      await page.mouse.move(spot!.x, spot!.y)
      await page.waitForTimeout(800)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      const partsButton = await page.getByRole('button', { name: NAMES.parts, exact: true }).count()
      note(`hover label at ${JSON.stringify(spot)}; Parts button with labels off: ${partsButton}`)

      await setViewSwitch(page, NAMES.labels, true)
      await page.mouse.move(0, 0)
      await page.mouse.move(spot!.x, spot!.y)
      await expect(page.getByRole('tooltip')).toContainText(core, { timeout: 10_000 })
      expect(problems).toEqual([])
    })
  })
})

/** Moves the mouse down the middle of the canvas until a label with `name` shows. */
async function findLabel(page: Page, name: string): Promise<{ x: number; y: number } | null> {
  const box = (await stageCanvas(page).boundingBox())!
  for (const across of [0.5, 0.45, 0.55]) {
    for (let down = 0.15; down <= 0.9; down += 0.03) {
      const spot = { x: box.x + box.width * across, y: box.y + box.height * down }
      await page.mouse.move(spot.x, spot.y)
      await page.waitForTimeout(250)
      const tip = page.getByRole('tooltip')
      if ((await tip.count()) > 0 && (await tip.innerText()).includes(name)) return spot
    }
  }
  return null
}

// ---------------------------------------------------------------------------------------------
// Criterion 6: render budget
// ---------------------------------------------------------------------------------------------

test.describe('6. render budget', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('full graphics: at most 48 draw calls and 160,000 triangles', async ({ page, isMobile }) => {
    const problems = await openPwr(page, { reducedMotion: false })
    if (TOGGLES) {
      await openControls(page, isMobile)
      await setViewSwitch(page, NAMES.lowGraphics, false)
    }
    const stats = await steadyStats(page)
    note(`full: ${stats.calls} calls, ${stats.triangles} triangles`)
    expect(stats.calls).toBeLessThanOrEqual(PART_BUDGET.calls)
    expect(stats.triangles).toBeLessThanOrEqual(PART_BUDGET.triangles)
    expect(problems).toEqual([])
  })

  test('low graphics: inside the same limits and cheaper than full', async ({ page, isMobile }) => {
    test.fixme(!TOGGLES, NEEDS_TOGGLES)
    const problems = await openPwr(page, { reducedMotion: false })
    await openControls(page, isMobile)
    await setViewSwitch(page, NAMES.lowGraphics, false)
    const full = await steadyStats(page)
    await setViewSwitch(page, NAMES.lowGraphics, true)
    const low = await steadyStats(page)
    note(
      `low: ${low.calls} calls, ${low.triangles} triangles (full ${full.calls}, ${full.triangles})`,
    )
    expect(low.calls).toBeLessThan(full.calls)
    expect(low.triangles).toBeLessThanOrEqual(full.triangles)
    expect(low.calls).toBeLessThanOrEqual(PART_BUDGET.calls)
    expect(low.triangles).toBeLessThanOrEqual(PART_BUDGET.triangles)
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 7: no leaks when leaving and coming back, no console errors
// ---------------------------------------------------------------------------------------------

test.describe('7. leaks and errors', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('leaving the page and coming back leaves the same GPU memory', async ({ page }) => {
    await countGlObjects(page)
    const problems = await openPwr(page, { reducedMotion: false })
    await page.waitForTimeout(2_000)
    const visits: { gl: LiveGl; stats: Stats }[] = [
      { gl: await liveGl(page), stats: await readStats(page) },
    ]
    const away: LiveGl[] = []
    for (let round = 0; round < 2; round++) {
      await page.getByRole('banner').getByRole('link', { name: NAMES.homeLink }).click()
      await expect(stageCanvas(page)).toHaveCount(0, { timeout: 30_000 })
      await page.waitForTimeout(1_500)
      away.push(await liveGl(page))
      await page.goBack()
      await waitForScene(page)
      await page.waitForTimeout(6_000)
      visits.push({ gl: await liveGl(page), stats: await readStats(page) })
    }
    note(`visits ${JSON.stringify(visits)}; away ${JSON.stringify(away)}`)
    for (const gone of away) expect(gone.contexts, 'no WebGL context is left alive').toBe(0)
    for (const visit of visits.slice(1)) {
      expect(visit.gl, 'live WebGL objects').toEqual(visits[0]!.gl)
      if (visits[0]!.stats.geometries !== undefined) {
        expect(visit.stats.geometries, 'renderer.info.memory.geometries').toBe(
          visits[0]!.stats.geometries,
        )
        expect(visit.stats.textures, 'renderer.info.memory.textures').toBe(
          visits[0]!.stats.textures,
        )
      }
    }
    if (visits[0]!.stats.geometries === undefined) {
      note('renderer.info.memory is not on the page; only the WebGL object counts were checked')
    }
    expect(problems).toEqual([])
  })

  test('a full session gives no console errors: sliders, SCRAM, reset and speed', async ({
    page,
    isMobile,
  }) => {
    const problems = await openPwr(page, { reducedMotion: false })
    await openControls(page, isMobile)
    await setSlider(page, NAMES.rods, 50)
    await setSpeed(page, '10x')
    await page.waitForTimeout(3_000)
    await scram(page)
    await page.waitForTimeout(4_000)
    await reset(page)
    await setSpeed(page, 'Pause')
    await page.waitForTimeout(1_000)
    await setSpeed(page, '1x')
    await page.waitForTimeout(2_000)
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Criterion 8: framed inside the stage, below the top bar. The shots are judged by eye.
// ---------------------------------------------------------------------------------------------

test.describe('8. framing', () => {
  test.fixme(!SCENE, NEEDS_SCENE)

  test('the canvas sits below the top bar and fills the stage', async ({ page, isMobile }) => {
    const problems = await openPwr(page)
    const screen = page.viewportSize()!
    const canvas = (await stageCanvas(page).boundingBox())!
    const bar = (await page.getByRole('banner').boundingBox())!
    note(
      `canvas x ${Math.round(canvas.x)}, y ${Math.round(canvas.y)}, ${Math.round(canvas.width)} x ${Math.round(canvas.height)}; bar bottom ${Math.round(bar.y + bar.height)}`,
    )
    expect(canvas.y, 'the canvas starts below the top bar').toBeGreaterThanOrEqual(
      bar.y + bar.height - 0.5,
    )
    expect(canvas.x).toBeGreaterThanOrEqual(-0.5)
    expect(canvas.x + canvas.width).toBeLessThanOrEqual(screen.width + 0.5)
    if (isMobile) {
      expect(canvas.width, 'full width on a phone').toBeGreaterThanOrEqual(screen.width * 0.95)
      expect(canvas.height, 'a real share of the phone screen').toBeGreaterThanOrEqual(
        screen.height * 0.4,
      )
    } else {
      expect(canvas.width, 'the 3D view takes most of the width').toBeGreaterThanOrEqual(
        screen.width * 0.55,
      )
      expect(
        canvas.y + canvas.height,
        'the whole canvas is on the first screen',
      ).toBeLessThanOrEqual(screen.height + 0.5)
      expect(canvas.height).toBeGreaterThanOrEqual(screen.height * 0.6)
    }
    expect(await sidewaysProblems(page)).toEqual([])
    expect(problems).toEqual([])
  })

  test('the whole model is inside the canvas, and nothing covers the core', async ({ page }) => {
    const problems = await openPwr(page)
    const image = await picture(page, undefined, DETAIL_WIDTH)
    const extent = modelExtent(image, MODEL_MIN_CELLS)
    note(`model: ${extentText(extent)}`)
    expect(extent).not.toBeNull()
    expect(extent!.top, 'room above the model').toBeGreaterThanOrEqual(0.02)
    expect(extent!.bottom, 'room below the model').toBeLessThanOrEqual(0.98)
    expect(extent!.left, 'room to the left').toBeGreaterThanOrEqual(0.02)
    expect(extent!.right, 'room to the right').toBeLessThanOrEqual(0.98)
    expect(extent!.bottom - extent!.top, 'the model is not small').toBeGreaterThanOrEqual(0.45)

    // The heading sits over the canvas on the desktop. It may touch the model, not hide it.
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox()
    if (heading) {
      const box = image.box
      const model = {
        left: box.x + extent!.left * box.width,
        right: box.x + extent!.right * box.width,
        top: box.y + extent!.top * box.height,
        bottom: box.y + extent!.bottom * box.height,
      }
      const overlapX = Math.max(
        0,
        Math.min(model.right, heading.x + heading.width) - Math.max(model.left, heading.x),
      )
      const overlapY = Math.max(
        0,
        Math.min(model.bottom, heading.y + heading.height) - Math.max(model.top, heading.y),
      )
      const modelArea = (model.right - model.left) * (model.bottom - model.top)
      note(`heading covers ${share((overlapX * overlapY) / modelArea)} of the model box`)
      expect((overlapX * overlapY) / modelArea).toBeLessThanOrEqual(0.05)
    }
    expect(problems).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------
// Shots. Run with SHOTS_DIR=<folder>. Each is judged by eye; see reviews/2.2-visual-reviewer-plan.md.
// ---------------------------------------------------------------------------------------------

test.describe('shots', () => {
  test.fixme(!SCENE, NEEDS_SCENE)
  test.skip(!SHOTS_DIR, 'Set SHOTS_DIR to take shots')

  test('first screen at full power', async ({ page, isMobile }) => {
    await openPwr(page, { reducedMotion: false })
    await shoot(page, 'pwr')
    if (isMobile) {
      await openControls(page, true)
      await shoot(page, 'sheet-open')
    }
  })

  test('low graphics', async ({ page, isMobile }) => {
    test.fixme(!TOGGLES, NEEDS_TOGGLES)
    await openPwr(page, { reducedMotion: false })
    await openControls(page, isMobile)
    await setViewSwitch(page, NAMES.lowGraphics, true)
    if (isMobile) await sheetButton(page).click()
    await page.waitForTimeout(3_000)
    await shoot(page, 'low')
  })

  test('rods part in, and the SCRAM as a series', async ({ page, isMobile }) => {
    await openPwr(page, { reducedMotion: false })
    await openControls(page, isMobile)
    await setSpeed(page, '60x')
    await setSlider(page, NAMES.rods, 40)
    await runFor(page, 300)
    await shoot(page, 'rods-40')
    await reset(page)
    await expect.poll(() => powerPercent(page), { timeout: 30_000 }).toBeGreaterThan(95)
    // Paused shots, so that each one is a known simulated time however slow the frames are. The clock
    // shows whole seconds, so "scram-2s" is between 1 and 3 s after the SCRAM.
    await setSpeed(page, 'Pause')
    const shownAtScram = await simTime(page)
    await scram(page)
    for (const afterS of [1, 2, 3, Math.ceil(SCRAM_S) + 1, 10]) {
      await setSpeed(page, '1x')
      await waitUntilSim(page, shownAtScram + afterS)
      await setSpeed(page, 'Pause')
      if (isMobile) await sheetButton(page).click()
      await page.waitForTimeout(1_500)
      await shoot(page, `scram-${afterS}s`)
      if (isMobile) await openControls(page, true)
    }
  })

  test('close views: core, rod drives, and the hover label', async ({ page, isMobile }) => {
    await openPwr(page, { reducedMotion: false })
    const toggle = page.getByRole('button', { name: NAMES.parts, exact: true })
    for (const [id, name] of [
      ['core', 'close-core'],
      ['control-rods', 'close-rods'],
      ['vessel', 'close-vessel'],
    ] as const) {
      // Parts that the content does not name yet are not in the list (step 2.8).
      if (!content.components.some((part) => part.id === id)) continue
      await toggle.click()
      const listId = (await toggle.getAttribute('aria-controls'))!
      await page.locator(`[aria-describedby="${listId}-${id}"]`).click()
      await page.waitForTimeout(3_000)
      await shoot(page, name)
      await page.getByRole('button', { name: 'Whole view' }).click()
      await page.waitForTimeout(2_000)
    }
    // Until the content names the vessel and the rods, a closer look comes from the zoom button.
    if (!content.components.some((part) => part.id === 'control-rods')) {
      for (let i = 0; i < 3; i++) {
        await page.getByRole('button', { name: STAGE_TEXT.zoomIn }).click()
        await page.waitForTimeout(800)
      }
      await page.waitForTimeout(3_000)
      await shoot(page, 'zoom-in')
      await page.getByRole('button', { name: STAGE_TEXT.resetView }).click()
      await page.waitForTimeout(3_000)
    }
    if (!isMobile) {
      const core = content.components.find((part) => part.id === 'core')?.label ?? 'Core'
      if (await findLabel(page, core)) await shoot(page, 'hover-core')
    }
  })

  test('labels off', async ({ page, isMobile }) => {
    test.fixme(!TOGGLES, NEEDS_TOGGLES)
    await openPwr(page, { reducedMotion: false })
    await openControls(page, isMobile)
    await setViewSwitch(page, NAMES.labels, false)
    if (isMobile) await sheetButton(page).click()
    await page.waitForTimeout(2_000)
    await shoot(page, 'labels-off')
  })
})
