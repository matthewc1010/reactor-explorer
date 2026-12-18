/**
 * Step 1.8: shared 3D kit, on the dev page /dev/kit.
 * Tested against the acceptance criteria in ROADMAP.md and sections 1, 4 and 5 of docs/SPEC.md.
 *
 * The kit lands in three parts. Choose the ones that have landed with KIT_PARTS, for example
 * KIT_PARTS=AB. The default is ABC, because all three parts have landed.
 *   A: stage (lights, background, bloom, camera, low graphics, reduced motion), vessel, fuel, rods
 *   B: pipes, pump and turbine
 *   C: labels and click to focus
 *
 * How it measures:
 * - Draw calls and triangles come from [data-testid="render-stats"], which reads renderer.info.
 * - "Is not blank" and "changes" compare ordinary screenshots. No browser method is replaced.
 * - WebGL is drawn in software here. No test measures a frame rate, and none may be added.
 *
 * SHOTS. Run with SHOTS_DIR=<folder> to save them. Each is taken at 1440 x 900 (desktop) and
 * 390 x 844 (phone). A shot only counts once somebody has opened it and looked.
 */
import { join } from 'node:path'
import { expect, type Locator, type Page, test } from '@playwright/test'

// Close views are slow to draw in software.
test.describe.configure({ timeout: 240_000 })

const LANDED = (process.env.KIT_PARTS ?? 'ABC').toUpperCase()
const SHOTS_DIR = process.env.SHOTS_DIR
/** Which parts to take shots of, for example SHOT_PARTS=B. The default is every landed part. */
const SHOT_PARTS = (process.env.SHOT_PARTS ?? LANDED).toUpperCase()
/** Name prefix for part A shots, for example SHOT_STEP=1.8a-r1 in a fix round. */
const SHOT_STEP = process.env.SHOT_STEP ?? '1.8a'

/**
 * The most that one whole frame of a reactor page may draw, every pass included. The reasons are in
 * reviews/1.8a-visual-reviewer.md.
 */
const BUDGET = {
  desktop: { calls: 150, triangles: 600_000 },
  phone: { calls: 120, triangles: 400_000 },
} as const
/** The share that the stage, vessel, core and rods may use. The rest is for pipes and machines. */
const PART_A_SHARE = 0.6

const EXAMPLES = ['pressurised', 'boiling', 'fast', 'gas'] as const

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

/** Collects everything that went wrong on a page. Call it before the first `goto`. */
function watchProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`exception: ${error.message}`))
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`)
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    const own = new URL(test.info().project.use.baseURL!).host
    if (url.protocol.startsWith('http') && url.host !== own) {
      problems.push(`other site: ${request.url()}`)
    }
  })
  return problems
}

interface Stats {
  readonly calls: number
  readonly triangles: number
}

async function readStats(page: Page): Promise<Stats> {
  const { drawCalls, triangles } = await page
    .getByTestId('render-stats')
    .evaluate((element) => ({ ...(element as HTMLElement).dataset }))
  return { calls: Number(drawCalls), triangles: Number(triangles) }
}

/** No movement and no effects, so that the tests of the camera and the page run faster. */
const PLAIN = 'still=1&low=1'

/** Opens the kit page with the choices in `query`, and waits until whole frames are being drawn. */
async function openKit(page: Page, query = PLAIN): Promise<string[]> {
  const problems = watchProblems(page)
  await page.goto(`./#/dev/kit?${query}`)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 60_000 })
  await expect
    .poll(async () => (await readStats(page)).calls, { timeout: 90_000 })
    .toBeGreaterThan(0)
  await settle(page)
  return problems
}

/** A small copy of the middle of the canvas, away from the panel, the buttons and the hint. */
interface Picture {
  readonly width: number
  readonly rgb: readonly number[]
}

async function picture(page: Page): Promise<Picture> {
  const box = (await page.locator('canvas').boundingBox())!
  const image = await page.screenshot({
    clip: {
      x: box.x + box.width * 0.2,
      y: box.y + box.height * 0.04,
      width: box.width * 0.62,
      height: box.height * 0.78,
    },
    timeout: 120_000,
  })
  return page.evaluate(async (data) => {
    const shot = new Image()
    shot.src = `data:image/png;base64,${data}`
    await shot.decode()
    const copy = document.createElement('canvas')
    copy.width = 360
    copy.height = Math.round((360 * shot.height) / shot.width)
    const context = copy.getContext('2d')!
    context.drawImage(shot, 0, 0, copy.width, copy.height)
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data
    const rgb: number[] = []
    for (let i = 0; i < pixels.length; i += 4) rgb.push(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!)
    return { width: copy.width, rgb }
  }, image.toString('base64'))
}

/** Share of pixels that clearly changed, from 0 to 1. */
function changed(before: Picture, after: Picture): number {
  if (before.rgb.length !== after.rgb.length) return 1
  let count = 0
  for (let i = 0; i < before.rgb.length; i += 3) {
    const difference = Math.max(
      Math.abs(before.rgb[i]! - after.rgb[i]!),
      Math.abs(before.rgb[i + 1]! - after.rgb[i + 1]!),
      Math.abs(before.rgb[i + 2]! - after.rgb[i + 2]!),
    )
    if (difference > 12) count += 1
  }
  return count / (before.rgb.length / 3)
}

/** Average of `value` over every pixel. Colours run from 0 to 255. */
function average(
  image: Picture,
  value: (red: number, green: number, blue: number) => number,
): number {
  let sum = 0
  for (let i = 0; i < image.rgb.length; i += 3) {
    sum += value(image.rgb[i]!, image.rgb[i + 1]!, image.rgb[i + 2]!)
  }
  return sum / (image.rgb.length / 3)
}

const brightness = (image: Picture) => average(image, (r, g, b) => (r + g + b) / 3)
const warmth = (image: Picture) => average(image, (r, _g, b) => r - b)

/** A plain gradient has many colours too, so this looks for edges. */
function edgeShare({ width, rgb }: Picture): number {
  let edges = 0
  for (let i = 3; i < rgb.length; i += 3) {
    if ((i / 3) % width !== 0 && Math.abs(rgb[i + 1]! - rgb[i - 2]!) > 12) edges += 1
  }
  return edges / (rgb.length / 3)
}

/** Waits until the picture stops changing, or for `limitMs` when it never does. */
async function settle(page: Page, limitMs = 15_000): Promise<Picture> {
  const end = Date.now() + limitMs
  let last = await picture(page)
  while (Date.now() < end) {
    await page.waitForTimeout(400)
    const next = await picture(page)
    const still = changed(last, next) < 0.001
    last = next
    if (still) break
  }
  return last
}

async function setSlider(page: Page, name: RegExp, value: number): Promise<Picture> {
  await page.getByRole('slider', { name }).fill(String(value))
  return settle(page)
}

/**
 * How far the page has scrolled, in pixels: the window plus every scrolling box around the canvas.
 * Since the Gate 1 fix the canvas starts below the top bar, so its top is not a measure of scroll.
 */
async function scrolled(page: Page): Promise<number> {
  return page.locator('canvas').evaluate((canvas) => {
    let total = window.scrollY
    // The window's own scroll is the root element's, so stop below it.
    for (let box = canvas.parentElement; box && box !== document.documentElement;) {
      total += box.scrollTop
      box = box.parentElement
    }
    return total
  })
}

async function middle(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

type Finger = readonly [x: number, y: number]

/** Moves real touch points. Each finger goes from its first place to its last in small steps. */
async function touch(page: Page, fingers: readonly (readonly [Finger, Finger])[]): Promise<void> {
  const session = await page.context().newCDPSession(page)
  const at = (share: number) =>
    fingers.map(([from, to], id) => ({
      id,
      x: from[0] + (to[0] - from[0]) * share,
      y: from[1] + (to[1] - from[1]) * share,
    }))
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let step = 1; step <= 12; step++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at(step / 12),
    })
    await page.waitForTimeout(16)
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
}

async function shoot(page: Page, name: string, step = '1.8a'): Promise<void> {
  const path = join(SHOTS_DIR!, `${step}-${name}-${test.info().project.name}.png`)
  await page.screenshot({ path, timeout: 120_000 })
}

// ---------------------------------------------------------------------------------------------
// Part A
// ---------------------------------------------------------------------------------------------

test.describe('part A: vessel, fuel and rods', () => {
  for (const example of EXAMPLES) {
    test(`${example}: is drawn, gives no errors and is inside the budget`, async ({
      page,
      isMobile,
    }) => {
      const problems = await openKit(page, `still=1&example=${example}`)
      const image = await picture(page)
      expect(edgeShare(image), 'share of pixels on an edge').toBeGreaterThan(0.01)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(wide, 'no sideways scrolling').toBeLessThanOrEqual(page.viewportSize()!.width)

      // The count goes up for one sample when the shadows are drawn again, so let it calm down.
      await page.waitForTimeout(1_500)
      const { calls, triangles } = await readStats(page)
      test.info().annotations.push({ type: 'budget', description: `${calls} / ${triangles}` })
      console.log(
        `[${test.info().project.name}] ${example}: ${calls} calls, ${triangles} triangles`,
      )
      const budget = isMobile ? BUDGET.phone : BUDGET.desktop
      expect(calls).toBeLessThanOrEqual(budget.calls * PART_A_SHARE)
      expect(triangles).toBeLessThanOrEqual(budget.triangles * PART_A_SHARE)
      expect(problems).toEqual([])
    })
  }

  for (const part of ['vessel', 'fuel', 'rods']) {
    test(`${part} can be shown alone`, async ({ page }) => {
      const problems = await openKit(page)
      const all = await picture(page)
      await page.getByRole('combobox', { name: 'Part' }).selectOption(part)
      const alone = await settle(page)
      expect(changed(all, alone), 'the view changed').toBeGreaterThan(0.05)
      expect(edgeShare(alone), 'share of pixels on an edge').toBeGreaterThan(0.005)
      expect(problems).toEqual([])
    })
  }

  test('the core is brighter with more power', async ({ page }) => {
    await openKit(page, `${PLAIN}&power=0`)
    const readings = [brightness(await picture(page))]
    for (const power of [50, 100]) readings.push(brightness(await setSlider(page, /power/i, power)))
    expect(readings[1]!, 'half power against none').toBeGreaterThan(readings[0]! + 1)
    expect(readings[2]!, 'full power against half').toBeGreaterThan(readings[1]! + 1)
  })

  test('the fuel gets warmer colours with temperature', async ({ page }) => {
    await openKit(page, `${PLAIN}&power=0&temperature=0`)
    const cold = warmth(await picture(page))
    expect(warmth(await setSlider(page, /temperature/i, 75))).toBeGreaterThan(cold + 1)
  })

  test('the rods follow their position', async ({ page }) => {
    await openKit(page, `${PLAIN}&rods=0`)
    const at = [await picture(page)]
    for (const out of [50, 100]) at.push(await setSlider(page, /rods/i, out))
    const half = changed(at[0]!, at[1]!)
    expect(half, 'first half').toBeGreaterThan(0.003)
    expect(changed(at[1]!, at[2]!), 'second half').toBeGreaterThan(0.003)
    expect(changed(at[0]!, at[2]!), 'all the way').toBeGreaterThan(half)
  })
})

test.describe('part A: camera and scrolling', () => {
  test('a drag turns the model', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse only')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 220, y, { steps: 8 })
    await page.mouse.up()
    expect(changed(start, await settle(page))).toBeGreaterThan(0.05)
  })

  test('a plain wheel scrolls the page and shows a hint', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse only')
    await openKit(page)
    const hint = page.getByText(/To zoom, hold/)
    await expect(hint).toHaveCSS('opacity', '0')
    // The hint stays for under two seconds, which can be one slow frame here, so watch for it first.
    const shown = page.waitForFunction(
      () => document.querySelector('[data-shown="true"]')?.textContent,
      null,
      { polling: 50, timeout: 30_000 },
    )
    const { x, y } = await middle(page)
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, 200)
    expect(await (await shown).jsonValue()).toMatch(/^To zoom, hold (Ctrl|Cmd) and scroll/)
    await expect.poll(() => scrolled(page), { timeout: 15_000 }).toBeGreaterThan(150)
    await expect(hint, 'goes away again').toHaveCSS('opacity', '0', { timeout: 20_000 })
  })

  test('Ctrl and the wheel zooms and does not scroll', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse only')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await page.mouse.move(x, y)
    await page.keyboard.down('Control')
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -120)
    await page.keyboard.up('Control')
    expect(changed(start, await settle(page))).toBeGreaterThan(0.05)
    expect(await scrolled(page)).toBe(0)
  })

  test('after a click on the model, the wheel zooms until the pointer leaves', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Mouse only')
    await openKit(page)
    // Since part C, a click on the model moves the camera to that part. Click empty background
    // instead, so that only the wheel can change the view.
    const box = (await page.locator('canvas').boundingBox())!
    await page.mouse.click(box.x + box.width * 0.88, box.y + box.height * 0.12)
    const start = await settle(page)
    await expect(page.getByRole('button', { name: 'Whole view' })).toHaveCount(0)
    const { x, y } = await middle(page)
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, -200)
    expect(changed(start, await settle(page))).toBeGreaterThan(0.03)
    expect(await scrolled(page)).toBe(0)
  })

  test('one finger up scrolls the page and does not turn the model', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Touch only')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await touch(page, [
      [
        [x, y + 100],
        [x + 10, y - 120],
      ],
    ])
    await expect.poll(() => scrolled(page), { timeout: 15_000 }).toBeGreaterThan(100)
    await page.locator('canvas').evaluate((canvas) => canvas.scrollIntoView({ block: 'start' }))
    expect(changed(start, await settle(page)), 'the model stayed still').toBeLessThan(0.01)
  })

  test('one finger sideways turns the model and does not scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Touch only')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await touch(page, [
      [
        [x - 80, y],
        [x + 80, y + 10],
      ],
    ])
    expect(changed(start, await settle(page))).toBeGreaterThan(0.05)
    expect(await scrolled(page)).toBe(0)
  })

  test('two fingers zoom', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Touch only')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await touch(page, [
      [
        [x, y - 40],
        [x, y - 140],
      ],
      [
        [x, y + 40],
        [x, y + 140],
      ],
    ])
    expect(changed(start, await settle(page))).toBeGreaterThan(0.1)
    expect(await scrolled(page)).toBe(0)
  })

  test('the zoom and reset buttons work with the keyboard', async ({ page }) => {
    await openKit(page)
    const start = await picture(page)
    await page.getByRole('button', { name: 'Zoom in' }).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    const near = await settle(page)
    expect(changed(start, near), 'zoomed in').toBeGreaterThan(0.05)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeFocused()
    await page.keyboard.press('Enter')
    expect(changed(near, await settle(page)), 'zoomed out').toBeGreaterThan(0.03)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Reset view' })).toBeFocused()
    await page.keyboard.press('Enter')
    expect(changed(start, await settle(page)), 'back at the start').toBeLessThan(0.005)
  })
})

test.describe('part A: low graphics and reduced motion', () => {
  test('low graphics turns off the effects and can be turned back on', async ({ page }) => {
    const problems = await openKit(page, 'still=1')
    const full = await readStats(page)
    const toggle = page.getByRole('checkbox', { name: 'Low graphics' })
    await toggle.focus()
    await page.keyboard.press('Space')
    // Bloom is a chain of extra full-screen passes, so turning it off saves many draw calls.
    await expect
      .poll(async () => (await readStats(page)).calls, { timeout: 30_000 })
      .toBeLessThan(full.calls - 10)
    expect(edgeShare(await settle(page)), 'still drawn').toBeGreaterThan(0.01)
    await page.keyboard.press('Space')
    await expect
      .poll(async () => (await readStats(page)).calls, { timeout: 30_000 })
      .toBeGreaterThanOrEqual(full.calls)
    expect(problems).toEqual([])
  })

  test('the system setting for reduced motion stops all idle movement', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openKit(page, 'low=1&view=close')
    await expect(page.getByRole('checkbox', { name: 'Reduced motion' })).toBeChecked()
    const start = await picture(page)
    await page.waitForTimeout(3_000)
    expect(changed(start, await picture(page))).toBeLessThan(0.001)
  })

  test('with reduced motion, the camera jumps', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openKit(page, 'low=1')
    const start = await picture(page)
    await page.getByRole('button', { name: 'Zoom in' }).press('Enter')
    let first = start
    const end = Date.now() + 20_000
    while (changed(start, first) < 0.01 && Date.now() < end) first = await picture(page)
    const last = await settle(page)
    expect(changed(start, last), 'the view changed').toBeGreaterThan(0.03)
    expect(changed(first, last), 'the first new picture was already the last').toBeLessThan(0.005)
  })
})

// ---------------------------------------------------------------------------------------------
// Part B: pipes, pump and turbine.
// ---------------------------------------------------------------------------------------------

/** The most that the picture changes by itself while nobody touches anything. */
async function ownMotion(page: Page): Promise<number> {
  let most = 0
  let last = await picture(page)
  for (let look = 0; look < 4; look++) {
    await page.waitForTimeout(300)
    const next = await picture(page)
    most = Math.max(most, changed(last, next))
    last = next
  }
  return most
}

/** One frame from the browser's own screen recording, with the time it was drawn, in seconds. */
interface Frame {
  readonly t: number
  readonly data: string
}

/**
 * Records what the screen shows for `ms`. Each frame carries the time it was drawn, so speeds can
 * be worked out per second of real time even when software drawing skips frames.
 */
async function record(page: Page, ms: number): Promise<Frame[]> {
  const session = await page.context().newCDPSession(page)
  const frames: Frame[] = []
  session.on('Page.screencastFrame', (frame) => {
    frames.push({ t: frame.metadata.timestamp ?? 0, data: frame.data })
    void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  })
  await session.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  await page.waitForTimeout(ms)
  await session.send('Page.stopScreencast')
  await session.detach()
  return frames
}

interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** For each frame: the brightness of each column of `box`, averaged down the box. */
async function columns(page: Page, frames: readonly Frame[], box: Box): Promise<number[][]> {
  return page.evaluate(
    async ({ images, box }) => {
      const out: number[][] = []
      for (const data of images) {
        const shot = new Image()
        shot.src = `data:image/png;base64,${data}`
        await shot.decode()
        // The recording can be smaller than the page, so scale the box to it.
        const scale = shot.width / window.innerWidth
        const copy = document.createElement('canvas')
        copy.width = Math.round(box.width)
        copy.height = Math.round(box.height)
        const context = copy.getContext('2d')!
        context.drawImage(
          shot,
          box.x * scale,
          box.y * scale,
          box.width * scale,
          box.height * scale,
          0,
          0,
          copy.width,
          copy.height,
        )
        const pixels = context.getImageData(0, 0, copy.width, copy.height).data
        const sums = new Array<number>(copy.width).fill(0)
        for (let i = 0; i < pixels.length; i += 4) {
          const x = (i / 4) % copy.width
          sums[x]! += (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3
        }
        out.push(sums.map((sum) => sum / copy.height))
      }
      return out
    },
    { images: frames.map((frame) => frame.data), box },
  )
}

/** How far, in pixels, the pattern in `b` has moved to the right of the pattern in `a`. */
function shift(a: readonly number[], b: readonly number[], most: number): number {
  let best = 0
  let bestScore = Infinity
  for (let s = -most; s <= most; s++) {
    let sum = 0
    let count = 0
    for (let x = most; x < a.length - most; x++) {
      sum += Math.abs(a[x]! - b[x + s]!)
      count += 1
    }
    const score = sum / count
    if (score < bestScore) {
      bestScore = score
      best = s
    }
  }
  return best
}

/** Speed of the pattern in `box`, in pixels per second. Positive means to the right. */
async function patternSpeed(page: Page, box: Box, most = 60): Promise<number> {
  const frames = await record(page, 4_000)
  const rows = await columns(page, frames, box)
  let moved = 0
  let time = 0
  for (let i = 1; i < frames.length; i++) {
    const dt = frames[i]!.t - frames[i - 1]!.t
    if (dt <= 0) continue
    moved += shift(rows[i - 1]!, rows[i]!, most)
    time += dt
  }
  return moved / time
}

/** Share of pixels that change per second inside `box`, over the screen recording. */
async function changePerSecond(page: Page, box: Box): Promise<number> {
  const frames = await record(page, 4_000)
  const rows = await columns(page, frames, box)
  let share = 0
  let time = 0
  for (let i = 1; i < frames.length; i++) {
    const dt = frames[i]!.t - frames[i - 1]!.t
    if (dt <= 0) continue
    const a = rows[i - 1]!
    const b = rows[i]!
    let moved = 0
    for (let x = 0; x < a.length; x++) if (Math.abs(a[x]! - b[x]!) > 3) moved += 1
    share += moved / a.length
    time += dt
  }
  return share / time
}

/*
 * The boxes below are measured from the top left corner of the canvas, at 1440 x 900, front view.
 * Since the Gate 1 fix the canvas starts below the top bar (1440 x 832 from y = 68), and the
 * model is drawn about 8% smaller, so they were measured again. `onCanvas` places them on the page.
 */
/** The straight top leg of the first (top) pipe in the pipes view. */
const TOP_PIPE: Box = { x: 452, y: 135, width: 518, height: 17 }
/** The bladed part of the turbine rotor. */
const ROTOR: Box = { x: 489, y: 305, width: 425, height: 111 }

/** The six pipes in the pipes view, top to bottom: their straight top legs. */
const PIPE_LEGS: readonly Box[] = [143, 235, 321, 408, 489, 578].map((y) => ({
  x: 464,
  y: y - 7,
  width: 139,
  height: 15,
}))

/** Moves a box measured on the canvas to where the canvas is on the page. */
async function onCanvas(page: Page, box: Box): Promise<Box> {
  const canvas = (await page.locator('canvas').boundingBox())!
  return { ...box, x: canvas.x + box.x, y: canvas.y + box.y }
}

/** Average colour of `box`, and how much the brightness varies inside it (its texture). */
async function look(
  page: Page,
  box: Box,
): Promise<{ readonly colour: readonly [number, number, number]; readonly spread: number }> {
  const image = await page.screenshot({ clip: box })
  return page.evaluate(async (data) => {
    const shot = new Image()
    shot.src = `data:image/png;base64,${data}`
    await shot.decode()
    const copy = document.createElement('canvas')
    copy.width = shot.width
    copy.height = shot.height
    const context = copy.getContext('2d')!
    context.drawImage(shot, 0, 0)
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data
    const sum = [0, 0, 0]
    const light: number[] = []
    for (let i = 0; i < pixels.length; i += 4) {
      sum[0]! += pixels[i]!
      sum[1]! += pixels[i + 1]!
      sum[2]! += pixels[i + 2]!
      light.push((pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3)
    }
    const n = pixels.length / 4
    const mean = light.reduce((a, b) => a + b, 0) / n
    const spread = Math.sqrt(light.reduce((a, b) => a + (b - mean) ** 2, 0) / n)
    return { colour: [sum[0]! / n, sum[1]! / n, sum[2]! / n] as const, spread }
  }, image.toString('base64'))
}

const PART_B = ['pipes', 'pump', 'turbine', 'loop'] as const

test.describe('part B: pipes, pump and turbine', () => {
  test.skip(!LANDED.includes('B'), 'Part B has not landed')

  for (const part of PART_B) {
    test(`${part}: is drawn, gives no errors and is inside the budget`, async ({
      page,
      isMobile,
    }) => {
      // Motion on, so that the flow particles are drawn and counted.
      const problems = await openKit(page, `part=${part}`)
      const image = await picture(page)
      expect(edgeShare(image), 'share of pixels on an edge').toBeGreaterThan(0.01)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(wide, 'no sideways scrolling').toBeLessThanOrEqual(page.viewportSize()!.width)
      await page.waitForTimeout(1_500)
      const full = await readStats(page)
      await page.getByRole('checkbox', { name: 'Low graphics' }).check()
      await settle(page)
      await page.waitForTimeout(1_500)
      const low = await readStats(page)
      console.log(
        `[${test.info().project.name}] ${part}: full ${full.calls} calls, ${full.triangles} triangles; low ${low.calls} calls, ${low.triangles} triangles`,
      )
      const budget = isMobile ? BUDGET.phone : BUDGET.desktop
      // The example loop is a vessel, a pump and pipes: less than a whole page.
      const share = part === 'loop' ? 1 : 1 - PART_A_SHARE
      expect(full.calls).toBeLessThanOrEqual(budget.calls * share)
      expect(full.triangles).toBeLessThanOrEqual(budget.triangles * share)
      expect(problems).toEqual([])
    })
  }

  const MOVERS = [
    ['pipes', /coolant flow/i],
    ['pump', /coolant flow/i],
    ['turbine', /steam to the turbine/i],
  ] as const
  for (const [part, slider] of MOVERS) {
    test(`${part}: stands still at zero flow and moves above it`, async ({ page }) => {
      const query = part === 'turbine' ? `low=1&part=${part}&steam=0` : `low=1&part=${part}&flow=0`
      await openKit(page, query)
      // The turbine may still be running down from its start.
      await expect.poll(() => ownMotion(page), { timeout: 120_000 }).toBeLessThan(0.002)
      await page.getByRole('slider', { name: slider }).fill('100')
      await page.waitForTimeout(3_000)
      expect(await ownMotion(page), 'at full').toBeGreaterThan(0.002)
    })
  }

  test('pipes: flow speed follows the flow rate, and goes the right way', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Measured at the desktop size')
    await openKit(page, 'low=1&part=pipes&flow=25')
    const speeds: number[] = []
    for (const flow of [25, 50, 100]) {
      await page.getByRole('slider', { name: /coolant flow/i }).fill(String(flow))
      await page.waitForTimeout(1_500)
      speeds.push(await patternSpeed(page, await onCanvas(page, TOP_PIPE)))
    }
    console.log(`pipe speed in px/s at 25, 50, 100%: ${speeds.map((s) => s.toFixed(1)).join(', ')}`)
    expect(speeds[0]!, 'moves to the right, the way of the arrows').toBeGreaterThan(0)
    expect(speeds[1]!).toBeGreaterThan(speeds[0]! * 1.4)
    expect(speeds[2]!).toBeGreaterThan(speeds[1]! * 1.4)
  })

  test('pipes: colour follows temperature', async ({ page }) => {
    await openKit(page, 'still=1&part=pipes&temperature=0')
    const cold = warmth(await picture(page))
    const hot = warmth(await setSlider(page, /temperature/i, 100))
    console.log(`pipes warmth: cold ${cold.toFixed(1)}, hot ${hot.toFixed(1)}`)
    expect(hot).toBeGreaterThan(cold + 3)
  })

  test('pipes: each coolant has its own look', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Measured at the desktop size')
    // Top to bottom: water, steam, carbon dioxide, sodium, lead, molten salt.
    await openKit(page, 'still=1&part=pipes&flow=0')
    const looks = []
    for (const leg of PIPE_LEGS) looks.push(await look(page, await onCanvas(page, leg)))
    console.log(
      looks
        .map(
          ({ colour, spread }) => `${colour.map(Math.round).join(',')} spread ${spread.toFixed(1)}`,
        )
        .join(' | '),
    )
    for (let i = 0; i < looks.length; i++) {
      for (let j = i + 1; j < looks.length; j++) {
        const a = looks[i]!
        const b = looks[j]!
        const colour = Math.hypot(
          a.colour[0] - b.colour[0],
          a.colour[1] - b.colour[1],
          a.colour[2] - b.colour[2],
        )
        const texture = Math.abs(a.spread - b.spread)
        expect(colour > 20 || texture > 6, `pipes ${i + 1} and ${j + 1} look different`).toBe(true)
      }
    }
  })

  test('turbine: spins faster with more steam', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Measured at the desktop size')
    // Software drawing gives about 7 frames a second here. Above about 20% a blade then moves more
    // than half the gap to the next one between frames, and the measure stops meaning anything.
    // At 60 frames a second that only happens far above 120%.
    await openKit(page, 'low=1&part=turbine&steam=5')
    const rates: number[] = []
    for (const steam of [5, 10, 20]) {
      await page.getByRole('slider', { name: /steam to the turbine/i }).fill(String(steam))
      // Let it come up to speed.
      await page.waitForTimeout(12_000)
      rates.push(await changePerSecond(page, await onCanvas(page, ROTOR)))
    }
    console.log(
      `rotor change per second at 5, 10, 20%: ${rates.map((r) => r.toFixed(2)).join(', ')}`,
    )
    expect(rates[1]!).toBeGreaterThan(rates[0]! * 1.3)
    expect(rates[2]!).toBeGreaterThan(rates[1]! * 1.3)
  })

  test('turbine: runs down slowly when the steam stops', async ({ page }) => {
    await openKit(page, 'low=1&part=turbine&steam=100')
    await page.waitForTimeout(10_000)
    await page.getByRole('slider', { name: /steam to the turbine/i }).fill('0')
    const start = Date.now()
    const after: string[] = []
    let stoppedAt = -1
    while (Date.now() - start < 120_000) {
      const motion = await ownMotion(page)
      const seconds = (Date.now() - start) / 1000
      after.push(`${seconds.toFixed(1)}s: ${motion.toFixed(4)}`)
      if (motion < 0.0005) {
        stoppedAt = seconds
        break
      }
    }
    console.log(`turbine run down: ${after.join(', ')}`)
    expect(stoppedAt, 'it stops in the end').toBeGreaterThan(0)
    expect(stoppedAt, 'it does not stop at once').toBeGreaterThan(4)
  })

  test('reduced motion: nothing moves, and arrows show the flow', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openKit(page, 'low=1&part=pipes&flow=0')
    await expect(page.getByRole('checkbox', { name: 'Reduced motion' })).toBeChecked()
    const none = await picture(page)
    const some = await setSlider(page, /coolant flow/i, 100)
    expect(changed(none, some), 'arrows came').toBeGreaterThan(0.002)
    await page.waitForTimeout(3_000)
    expect(changed(some, await picture(page)), 'nothing moves').toBeLessThan(0.001)
  })

  for (const part of ['pump', 'turbine'] as const) {
    test(`reduced motion: the ${part} stands still and shows that it turns`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const key = part === 'turbine' ? 'steam' : 'flow'
      await openKit(page, `low=1&part=${part}&${key}=0`)
      const none = await picture(page)
      const slider = part === 'turbine' ? /steam to the turbine/i : /coolant flow/i
      const some = await setSlider(page, slider, 100)
      expect(changed(none, some), 'a sign of turning came').toBeGreaterThan(0.001)
      await page.waitForTimeout(3_000)
      expect(changed(some, await picture(page)), 'nothing moves').toBeLessThan(0.001)
    })
  }

  test('low graphics lowers the particle count', async ({ page }) => {
    // Particles are only drawn while things move. Compare with motion off to find their cost.
    const read = async (query: string) => {
      // A new address after # alone does not load the page again, so leave it first.
      await page.goto('about:blank')
      await openKit(page, `part=pipes&${query}`)
      await page.waitForTimeout(1_500)
      return readStats(page)
    }
    const fullMoving = await read('low=0')
    const fullStill = await read('still=1')
    const lowMoving = await read('low=1')
    const lowStill = await read('low=1&still=1')
    const full = fullMoving.triangles - fullStill.triangles
    const low = lowMoving.triangles - lowStill.triangles
    console.log(`particle triangles: full ${full}, low ${low}`)
    expect(full).toBeGreaterThan(0)
    expect(low).toBeLessThan(full * 0.7)
  })
})

test.describe('part C: labels and focus', () => {
  test.skip(!LANDED.includes('C'), 'Part C has not landed')

  const label = (page: Page) => page.getByRole('tooltip')
  const back = (page: Page) => page.getByRole('button', { name: 'Whole view' })

  /** A point on the fuel of the pressurised example, in the front view. */
  async function onCore(page: Page) {
    const box = (await page.locator('canvas').boundingBox())!
    return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.66 }
  }

  async function expectOneLine(page: Page) {
    await expect(label(page)).toBeVisible({ timeout: 30_000 })
    const name = (await label(page).locator('strong').innerText()).trim()
    const words = (await label(page).innerText()).trim().split(/\s+/)
    expect(name.length, 'has a name').toBeGreaterThan(2)
    expect(words.length, words.join(' ')).toBeGreaterThan(5)
    expect(words.length, 'one line, not a paragraph').toBeLessThan(35)
  }

  test('a hover shows a name and one line, and it goes when the pointer leaves', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Mouse only')
    const problems = await openKit(page)
    await expect(label(page)).toHaveCount(0)
    const { x, y } = await onCore(page)
    await page.mouse.move(x, y)
    await expectOneLine(page)
    const box = (await page.locator('canvas').boundingBox())!
    await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.12)
    await expect(label(page)).toHaveCount(0, { timeout: 30_000 })
    expect(problems).toEqual([])
  })

  test('the label stays inside the screen near the edges', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse only')
    await openKit(page)
    const box = (await page.locator('canvas').boundingBox())!
    // The right hand nozzle of the pressurised vessel, near the right of the model.
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.5)
    await expect(label(page)).toBeVisible({ timeout: 30_000 })
    const tip = (await label(page).boundingBox())!
    expect(tip.x).toBeGreaterThanOrEqual(0)
    expect(tip.x + tip.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    expect(tip.y).toBeGreaterThanOrEqual(0)
  })

  test('a click moves the camera to the part, and "Whole view" goes back', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Tap is tested on its own')
    const problems = await openKit(page)
    const start = await picture(page)
    const { x, y } = await onCore(page)
    await page.mouse.click(x, y)
    await expect(back(page)).toBeVisible({ timeout: 30_000 })
    const near = await settle(page)
    expect(changed(start, near), 'the camera moved').toBeGreaterThan(0.1)
    await back(page).click()
    await expect(back(page)).toHaveCount(0, { timeout: 30_000 })
    expect(changed(start, await settle(page)), 'back at the start').toBeLessThan(0.01)
    expect(problems).toEqual([])
  })

  test('Escape also goes back to the whole view', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Keyboard')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await onCore(page)
    await page.mouse.click(x, y)
    await expect(back(page)).toBeVisible({ timeout: 30_000 })
    await settle(page)
    await page.keyboard.press('Escape')
    await expect(back(page)).toHaveCount(0, { timeout: 30_000 })
    // The pointer is still on the core, so its label shows. Move it off before comparing.
    const box = (await page.locator('canvas').boundingBox())!
    await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.12)
    await expect(label(page)).toHaveCount(0, { timeout: 30_000 })
    expect(changed(start, await settle(page))).toBeLessThan(0.01)
  })

  test('a tap on a phone shows the label, and the camera can come back', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Touch only')
    const problems = await openKit(page)
    const start = await picture(page)
    const { x, y } = await onCore(page)
    await page.touchscreen.tap(x, y)
    await expectOneLine(page)
    // A tap may also focus. If it does, there must be a way back.
    if (await back(page).isVisible()) {
      await settle(page)
      await back(page).tap()
      await expect(back(page)).toHaveCount(0, { timeout: 30_000 })
      expect(changed(start, await settle(page))).toBeLessThan(0.01)
    }
    expect(await scrolled(page), 'the tap did not scroll').toBe(0)
    expect(problems).toEqual([])
  })

  test('keyboard: the parts list focuses a part and tells screen readers', async ({ page }) => {
    await openKit(page)
    const start = await picture(page)
    const parts = page.getByRole('button', { name: 'Parts' })
    await parts.focus()
    await page.keyboard.press('Enter')
    await expect(parts).toHaveAttribute('aria-expanded', 'true')
    const list = page.getByRole('list', { name: 'Parts of the model' })
    await expect(list).toBeVisible()
    const items = list.getByRole('button')
    expect(await items.count(), 'parts in the list').toBeGreaterThanOrEqual(4)
    await page.keyboard.press('Tab')
    await expect(items.first()).toBeFocused()
    const first = (await items.first().innerText()).trim()
    await page.keyboard.press('Enter')
    await expect(back(page)).toBeVisible({ timeout: 30_000 })
    const said = page.getByText(new RegExp(`^Showing ${first}`))
    await expect(said).toBeAttached()
    // A screen reader hears it only from a live region.
    const live = await said.evaluate(
      (element) =>
        element
          .closest('[aria-live], [role="status"], [role="alert"]')
          ?.getAttribute('aria-live') ??
        element.closest('[role="status"], [role="alert"]')?.getAttribute('role') ??
        null,
    )
    expect(live, 'inside a live region').not.toBeNull()
    expect(changed(start, await settle(page)), 'the camera moved').toBeGreaterThan(0.05)
    // Keyboard focus must not be lost to the page body.
    const active = await page.evaluate(() => document.activeElement?.tagName ?? 'none')
    expect(active, 'focus is still on a control').not.toBe('BODY')
    await back(page).focus()
    await page.keyboard.press('Enter')
    await expect(back(page)).toHaveCount(0, { timeout: 30_000 })
    expect(changed(start, await settle(page))).toBeLessThan(0.01)
  })

  for (const part of ['vessel', 'fuel', 'rods', 'pipes', 'pump', 'turbine', 'loop'] as const) {
    test(`${part}: has labelled parts in the list`, async ({ page }) => {
      await openKit(page, `${PLAIN}&part=${part}`)
      await page.getByRole('button', { name: 'Parts' }).click()
      const items = page.getByRole('list', { name: 'Parts of the model' }).getByRole('listitem')
      const count = await items.count()
      const names: string[] = []
      for (let i = 0; i < count; i++) {
        const text = (await items.nth(i).innerText()).trim()
        const words = (await items.nth(i).textContent())!.trim().split(/\s+/)
        names.push(text.split('\n')[0]!)
        expect(words.length, `${text}: name and one line`).toBeGreaterThan(5)
        expect(words.length, `${text}: one line`).toBeLessThan(40)
      }
      console.log(`${part}: ${names.join(', ')}`)
      expect(count).toBeGreaterThanOrEqual(1)
    })
  }

  test('the render budget is shown with the counts', async ({ page, isMobile }) => {
    await openKit(page)
    const text = await page.getByRole('status').filter({ hasText: 'draw calls' }).innerText()
    const budget = isMobile ? BUDGET.phone : BUDGET.desktop
    expect(text).toContain(`of ${budget.calls} draw calls`)
    expect(text).toContain(`of ${budget.triangles.toLocaleString('en')} triangles`)
  })

  test('with reduced motion, focus jumps', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse only')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openKit(page, 'low=1')
    const start = await picture(page)
    const { x, y } = await onCore(page)
    await page.mouse.click(x, y)
    let first = start
    const end = Date.now() + 30_000
    while (changed(start, first) < 0.05 && Date.now() < end) first = await picture(page)
    const last = await settle(page)
    expect(changed(start, last), 'the view changed').toBeGreaterThan(0.05)
    // The label is in both pictures, so compare only the model: a small change is allowed.
    expect(changed(first, last), 'the first new picture was already the last').toBeLessThan(0.01)
  })
})

// ---------------------------------------------------------------------------------------------
// Gate 1 fix: the stage and the top bar
// ---------------------------------------------------------------------------------------------

test.describe('the stage and the top bar', () => {
  test.skip(!LANDED.includes('C'), 'Part C has not landed')

  /** What is drawn on top at the middle of `name`: true when it is the control itself. */
  async function onTop(page: Page, name: string): Promise<string> {
    const control = page.getByRole('button', { name, exact: true })
    const box = (await control.boundingBox())!
    return control.evaluate(
      (element, [x, y]) => {
        const top = document.elementFromPoint(x!, y!)
        if (top && element.contains(top)) return 'the control'
        return top
          ? `${top.tagName.toLowerCase()} "${top.textContent?.trim().slice(0, 30)}"`
          : 'nothing'
      },
      [box.x + box.width / 2, box.y + box.height / 2],
    )
  }

  async function barBottom(page: Page): Promise<number> {
    const bar = (await page.locator('header').first().boundingBox())!
    return bar.y + bar.height
  }

  test('the stage starts below the top bar, and nothing on it is covered', async ({ page }) => {
    const problems = await openKit(page)
    const canvas = (await page.locator('canvas').boundingBox())!
    expect(canvas.y, 'the canvas starts below the bar').toBeGreaterThanOrEqual(
      await barBottom(page),
    )
    for (const name of ['Parts', 'Zoom in', 'Zoom out', 'Reset view']) {
      expect(await onTop(page, name), name).toBe('the control')
    }
    await page.getByRole('button', { name: 'Parts', exact: true }).click()
    await page
      .getByRole('list', { name: 'Parts of the model' })
      .getByRole('button', { name: 'Reactor vessel' })
      .click()
    await expect(page.getByRole('button', { name: 'Whole view' })).toBeVisible({ timeout: 30_000 })
    expect(await onTop(page, 'Whole view'), 'Whole view').toBe('the control')
    expect(problems).toEqual([])
  })

  // A real small phone, with the browser's own bars, has a short stage like these.
  for (const [width, height] of [
    [375, 667],
    [390, 560],
  ] as const) {
    test(`the open parts list stays inside a short phone stage (${width} x ${height})`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'Phone sizes')
      await page.setViewportSize({ width, height })
      await openKit(page)
      await page.getByRole('button', { name: 'Parts', exact: true }).tap()
      const list = page.getByRole('list', { name: 'Parts of the model' })
      await expect(list).toBeVisible()
      const box = (await list.locator('xpath=..').boundingBox())!
      const canvas = (await page.locator('canvas').boundingBox())!
      expect(box.y, 'the list starts inside the stage').toBeGreaterThanOrEqual(canvas.y)
      expect(box.y, 'the list starts below the top bar').toBeGreaterThanOrEqual(
        await barBottom(page),
      )
      // There is more than fits, so the list scrolls.
      const scrolls = await list
        .locator('xpath=..')
        .evaluate((element) => element.scrollHeight > element.clientHeight)
      expect(scrolls, 'the list scrolls').toBe(true)
    })
  }
})

// ---------------------------------------------------------------------------------------------
// Gate 1 fix round 2: the parts list fits the stage at every size, also after a resize
// ---------------------------------------------------------------------------------------------

test.describe('the parts list at every size', () => {
  test.skip(!LANDED.includes('C'), 'Part C has not landed')

  const toggle = (page: Page) => page.getByRole('button', { name: 'Parts', exact: true })
  const list = (page: Page) => page.getByRole('list', { name: 'Parts of the model' })
  /** The box around the list: the hint and the list itself. It is the part that scrolls. */
  const panel = (page: Page) => list(page).locator('xpath=..')

  async function press(isMobile: boolean, target: Locator) {
    if (isMobile) await target.tap()
    else await target.click()
  }

  /** Every way the open list can go past the stage or under the top bar. Empty when it fits. */
  async function outside(page: Page): Promise<string[]> {
    const box = (await panel(page).boundingBox())!
    const canvas = (await page.locator('canvas').boundingBox())!
    const bar = (await page.locator('header').first().boundingBox())!
    const view = page.viewportSize()!
    const faults: string[] = []
    const at = `list x ${box.x.toFixed(0)} to ${(box.x + box.width).toFixed(0)}, y ${box.y.toFixed(0)} to ${(box.y + box.height).toFixed(0)}`
    if (box.y < canvas.y) faults.push(`${at}: top above the stage (${canvas.y})`)
    if (box.y < bar.y + bar.height) faults.push(`${at}: top under the bar (${bar.y + bar.height})`)
    if (box.y + box.height > canvas.y + canvas.height + 0.5) {
      faults.push(`${at}: bottom below the stage (${canvas.y + canvas.height})`)
    }
    if (box.x < canvas.x) faults.push(`${at}: left of the stage`)
    if (box.x + box.width > canvas.x + canvas.width + 0.5) faults.push(`${at}: right of the stage`)
    if (box.y + box.height > view.height + 0.5) faults.push(`${at}: below the screen`)
    if (box.width < 150) faults.push(`${at}: too narrow to read`)
    if (box.height < 100) faults.push(`${at}: too short to use`)
    return faults
  }

  /** Each item, brought into view inside the list, is the thing on top at its middle. */
  async function reachable(page: Page): Promise<string[]> {
    const items = list(page).getByRole('button')
    const count = await items.count()
    const faults: string[] = []
    for (let i = 0; i < count; i++) {
      const item = items.nth(i)
      await item.evaluate((element) => element.scrollIntoView({ block: 'nearest' }))
      const box = (await item.boundingBox())!
      const top = await item.evaluate(
        (element, [x, y]) => {
          const hit = document.elementFromPoint(x!, y!)
          return hit && element.contains(hit) ? 'ok' : (hit?.textContent?.slice(0, 30) ?? 'nothing')
        },
        [box.x + box.width / 2, box.y + box.height / 2],
      )
      if (top !== 'ok') faults.push(`${await item.innerText()}: covered by "${top}"`)
    }
    expect(
      await page.evaluate(() => window.scrollY),
      'reaching items did not scroll the page',
    ).toBe(0)
    return faults
  }

  const PHONE_SIZES = [
    [375, 667],
    [390, 560],
    [390, 844],
    [844, 390],
  ] as const
  const DESKTOP_SIZES = [
    [1280, 800],
    [1440, 900],
  ] as const

  for (const [width, height] of [...PHONE_SIZES, ...DESKTOP_SIZES]) {
    const phone = PHONE_SIZES.some(([w, h]) => w === width && h === height)
    test(`${width} x ${height}: the list fits, every item can be picked, and it closes`, async ({
      page,
      isMobile,
    }) => {
      test.skip(phone !== isMobile, phone ? 'Phone sizes' : 'Desktop sizes')
      await page.setViewportSize({ width, height })
      const problems = await openKit(page, `${PLAIN}&part=loop`)
      await press(isMobile, toggle(page))
      await expect(list(page)).toBeVisible()
      expect(await outside(page)).toEqual([])
      expect(await reachable(page)).toEqual([])
      // The last item, which on a short stage is only reached by scrolling the list.
      const items = list(page).getByRole('button')
      const last = items.last()
      const name = (await last.innerText()).trim()
      await press(isMobile, last)
      await expect(list(page)).toBeHidden()
      await expect(page.getByRole('button', { name: 'Whole view' })).toBeVisible({
        timeout: 30_000,
      })
      await expect(page.getByText(new RegExp(`^Showing ${name}`))).toBeAttached()
      // A press on the Parts button again opens it, and a second press closes it.
      await press(isMobile, toggle(page))
      await expect(list(page)).toBeVisible()
      expect(await outside(page), 'fits in a focus view too').toEqual([])
      await press(isMobile, toggle(page))
      await expect(list(page)).toBeHidden()
      // A press on the model closes it.
      await press(isMobile, toggle(page))
      await expect(list(page)).toBeVisible()
      const canvas = (await page.locator('canvas').boundingBox())!
      if (isMobile) await page.touchscreen.tap(canvas.x + 40, canvas.y + canvas.height - 30)
      else await page.mouse.click(canvas.x + canvas.width * 0.5, canvas.y + 30)
      await expect(list(page)).toBeHidden()
      // Escape closes it and gives focus back to the button.
      await toggle(page).focus()
      await page.keyboard.press('Enter')
      await expect(list(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(list(page)).toBeHidden()
      await expect(toggle(page)).toBeFocused()
      expect(problems).toEqual([])
    })
  }

  test('the list is fitted again when the phone turns or the window changes size', async ({
    page,
    isMobile,
  }) => {
    // Each new size is drawn again in software, which is slow. This is time, not a looser check.
    test.setTimeout(900_000)
    await openKit(page, `${PLAIN}&part=loop`)
    await press(isMobile, toggle(page))
    await expect(list(page)).toBeVisible()
    const steps = isMobile
      ? ([
          [844, 390],
          [390, 844],
          [390, 560],
          [375, 667],
          [390, 844],
        ] as const)
      : ([
          [1280, 800],
          [1440, 600],
          [1024, 500],
          [1440, 900],
        ] as const)
    for (const [width, height] of steps) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(500)
      await expect(list(page), `still open at ${width} x ${height}`).toBeVisible()
      expect(await outside(page), `${width} x ${height}`).toEqual([])
      expect(await reachable(page), `${width} x ${height}`).toEqual([])
      const box = (await panel(page).boundingBox())!
      console.log(
        `[${test.info().project.name}] open list after resize to ${width} x ${height}: x ${Math.round(box.x)} to ${Math.round(box.x + box.width)}, y ${Math.round(box.y)} to ${Math.round(box.y + box.height)}`,
      )
    }
  })

  test('on a phone held sideways the stage fits the screen and its buttons can be reached', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Phone only')
    await page.setViewportSize({ width: 844, height: 390 })
    await openKit(page)
    const canvas = (await page.locator('canvas').boundingBox())!
    expect(canvas.y + canvas.height, 'the stage ends on the screen').toBeLessThanOrEqual(390.5)
    for (const name of ['Parts', 'Zoom in', 'Zoom out', 'Reset view']) {
      const control = page.getByRole('button', { name, exact: true })
      const box = (await control.boundingBox())!
      expect(box.y + box.height, `${name} is on the screen`).toBeLessThanOrEqual(390)
      const top = await control.evaluate(
        (element, [x, y]) => element.contains(document.elementFromPoint(x!, y!)),
        [box.x + box.width / 2, box.y + box.height / 2],
      )
      expect(top, `${name} is on top`).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// Shots
// ---------------------------------------------------------------------------------------------

test.describe('shots', () => {
  test.skip(!SHOTS_DIR, 'Set SHOTS_DIR to take the screenshots')

  const SHOTS: Record<string, string> = {
    // The cut is clear, the wall has thickness, and nothing pokes through.
    pressurised: 'example=pressurised',
    boiling: 'example=boiling',
    fast: 'example=fast',
    gas: 'example=gas',
    'fast-left': 'example=fast&view=left',
    'gas-left': 'example=gas&view=left',
    'pressurised-close': 'example=pressurised&view=close',
    // Rods cover the core when fully in, clear it when fully out, and stay inside the vessel.
    'pressurised-rods-in': 'example=pressurised&rods=0&view=close',
    'boiling-rods-in': 'example=boiling&rods=0',
    'boiling-rods-out': 'example=boiling&rods=100',
    'fast-rods-in': 'example=fast&rods=0&view=close',
    // Calm at zero power, strong but not burnt out at the top.
    'pressurised-power-0': 'example=pressurised&power=0',
    'pressurised-power-120': 'example=pressurised&power=120&temperature=100&view=close',
    // Plainer than normal, but still finished.
    'pressurised-low': 'example=pressurised&low=1',
    // Added in fix round 1: the places where parts went through each other or hung in the air.
    'boiling-rods-out-left': 'example=boiling&rods=100&view=left',
    'boiling-rods-out-close': 'example=boiling&rods=100&view=close',
    'boiling-back': 'example=boiling&view=back',
    'fast-close': 'example=fast&view=close',
    'fast-above': 'example=fast&view=above',
    'fast-rods-out-close': 'example=fast&rods=100&view=close',
    'pressurised-left': 'example=pressurised&view=left',
    'pressurised-rods-out-close': 'example=pressurised&rods=100&view=close',
    'gas-close': 'example=gas&view=close',
    'gas-right': 'example=gas&view=right',
  }
  for (const [name, query] of Object.entries(SHOTS)) {
    test(name, async ({ page }) => {
      test.skip(!SHOT_PARTS.includes('A'), 'Part A shots not chosen')
      await openKit(page, `still=1&${query}`)
      await shoot(page, name, SHOT_STEP)
    })
  }

  // Part B. "still=1" turns on reduced motion, which shows arrows. The others are moving.
  const SHOTS_B: Record<string, string> = {
    // Six coolants side by side: each must have its own look.
    pipes: 'still=1&part=pipes',
    'pipes-moving': 'part=pipes',
    'pipes-moving-low': 'low=1&part=pipes',
    'pipes-cold': 'still=1&part=pipes&temperature=0',
    'pipes-hot': 'still=1&part=pipes&temperature=100',
    'pipes-no-flow': 'still=1&part=pipes&flow=0',
    'pipes-close': 'part=pipes&view=close',
    'pipes-left': 'part=pipes&view=left',
    'pipes-above': 'part=pipes&view=above',
    pump: 'still=1&part=pump',
    'pump-moving': 'part=pump',
    'pump-left': 'part=pump&view=left',
    'pump-above': 'part=pump&view=above',
    'pump-close': 'part=pump&view=close',
    turbine: 'still=1&part=turbine',
    'turbine-moving': 'part=turbine',
    'turbine-no-steam': 'still=1&part=turbine&steam=0',
    'turbine-left': 'part=turbine&view=left',
    'turbine-above': 'part=turbine&view=above',
    'turbine-back': 'part=turbine&view=back',
    'turbine-close': 'part=turbine&view=close',
    loop: 'still=1&part=loop',
    'loop-moving': 'part=loop',
    'loop-low': 'low=1&part=loop',
    'loop-left': 'part=loop&view=left',
    'loop-right': 'part=loop&view=right',
    'loop-above': 'part=loop&view=above',
    'loop-back': 'part=loop&view=back',
    'loop-close': 'part=loop&view=close',
  }
  for (const [name, query] of Object.entries(SHOTS_B)) {
    test(`B ${name}`, async ({ page }) => {
      test.skip(!SHOT_PARTS.includes('B'), 'Part B shots not chosen')
      await openKit(page, query)
      await page.waitForTimeout(2_000)
      await shoot(page, name, '1.8b')
    })
  }

  // Part C. Each shot opens a view, then points at or picks a part, given as a share of the canvas.
  const SHOTS_C: Record<
    string,
    { query: string; at?: [number, number]; pick?: string; list?: boolean }
  > = {
    'hover-fuel': { query: 'still=1', at: [0.5, 0.66] },
    'hover-nozzle': { query: 'still=1', at: [0.62, 0.5] },
    'focus-fuel': { query: 'still=1', pick: 'Fuel assemblies' },
    'focus-rods': { query: 'still=1', pick: 'Control rods' },
    'focus-drives': { query: 'still=1', pick: 'Rod drives' },
    'focus-vessel': { query: 'still=1', pick: 'Reactor vessel' },
    'parts-list': { query: 'still=1', list: true },
    'boiling-focus-rods': { query: 'still=1&example=boiling', pick: 'Control rods' },
    'fast-hover': { query: 'still=1&example=fast', at: [0.5, 0.6] },
    'pipes-hover': { query: 'still=1&part=pipes', at: [0.55, 0.17] },
    'pump-focus': { query: 'still=1&part=pump', list: true },
    'turbine-hover': { query: 'still=1&part=turbine', at: [0.5, 0.45] },
    'loop-list': { query: 'still=1&part=loop', list: true },
    'loop-hover-pump': { query: 'still=1&part=loop', at: [0.6, 0.53] },
    'link-focus-rods': { query: 'still=1&focus=rods' },
    'link-focus-turbine': { query: 'still=1&part=turbine&focus=turbine' },
  }
  for (const [name, { query, at, pick, list }] of Object.entries(SHOTS_C)) {
    test(`C ${name}`, async ({ page, isMobile }) => {
      test.skip(!SHOT_PARTS.includes('C'), 'Part C shots not chosen')
      await openKit(page, query)
      const box = (await page.locator('canvas').boundingBox())!
      if (at) {
        const x = box.x + box.width * at[0]
        const y = box.y + box.height * at[1]
        if (isMobile) await page.touchscreen.tap(x, y)
        else await page.mouse.move(x, y)
        await page
          .getByRole('tooltip')
          .waitFor({ timeout: 30_000 })
          .catch(() => {})
      }
      if (pick || list) await page.getByRole('button', { name: 'Parts' }).click()
      if (pick) {
        await page
          .getByRole('list', { name: 'Parts of the model' })
          .getByRole('button', { name: pick })
          .click()
      }
      await settle(page)
      await shoot(page, name, '1.8c')
    })
  }
})
