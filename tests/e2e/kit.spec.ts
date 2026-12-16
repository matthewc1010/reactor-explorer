/**
 * Step 1.8: shared 3D kit, on the dev page /dev/kit.
 * Tested against the acceptance criteria in ROADMAP.md and sections 1, 4 and 5 of docs/SPEC.md.
 *
 * The kit lands in three parts. Choose the ones that have landed with KIT_PARTS, for example
 * KIT_PARTS=AB. The default is A, because only part A has landed so far.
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
import { expect, type Page, test } from '@playwright/test'

// Close views are slow to draw in software.
test.describe.configure({ timeout: 240_000 })

const LANDED = (process.env.KIT_PARTS ?? 'A').toUpperCase()
const SHOTS_DIR = process.env.SHOTS_DIR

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

/** How far the page has scrolled past the canvas. */
async function scrolled(page: Page): Promise<number> {
  return page.locator('canvas').evaluate((canvas) => 0 - canvas.getBoundingClientRect().top)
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

async function shoot(page: Page, name: string): Promise<void> {
  const path = join(SHOTS_DIR!, `1.8a-${name}-${test.info().project.name}.png`)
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
    const start = await picture(page)
    const { x, y } = await middle(page)
    await page.mouse.click(x, y)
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
// Parts B and C. Not built yet: the names of parts and sliders are guesses to correct then.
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

test.describe('part B: pipes, pump and turbine', () => {
  test.skip(!LANDED.includes('B'), 'Part B has not landed')

  // "Faster with more" cannot be measured here, because software drawing skips frames unevenly.
  // Judge speed and direction by eye, from several shots in a row.
  for (const part of ['pipe', 'pump', 'turbine']) {
    test(`${part}: stands still at zero flow and moves above it`, async ({ page }) => {
      await openKit(page, `part=${part}&flow=0`)
      expect(await ownMotion(page), 'at zero').toBeLessThan(0.002)
      await setSlider(page, /flow/i, 100)
      expect(await ownMotion(page), 'at full').toBeGreaterThan(0.002)
    })
  }

  test('the pipe turns from blue to a warm colour with temperature', async ({ page }) => {
    await openKit(page, 'still=1&part=pipe&temperature=0')
    const cold = warmth(await picture(page))
    expect(warmth(await setSlider(page, /temperature/i, 75))).toBeGreaterThan(cold + 1)
  })

  test('reduced motion is calm, and still shows if there is flow', async ({ page }) => {
    await openKit(page, 'still=1&part=pipe&flow=0')
    const none = await picture(page)
    expect(changed(none, await setSlider(page, /flow/i, 100))).toBeGreaterThan(0.002)
  })
})

test.describe('part C: labels and focus', () => {
  test.skip(!LANDED.includes('C'), 'Part C has not landed')

  const label = (page: Page) => page.getByRole('tooltip')

  test('a hover, or a tap on a phone, shows a name and one line', async ({ page, isMobile }) => {
    await openKit(page)
    const { x, y } = await middle(page)
    if (isMobile) await page.touchscreen.tap(x, y)
    else await page.mouse.move(x, y)
    await expect(label(page)).toBeVisible()
    const words = (await label(page).innerText()).trim().split(/\s+/)
    expect(words.length, words.join(' ')).toBeGreaterThan(5)
    expect(words.length, 'one line, not a paragraph').toBeLessThan(35)
  })

  test('a click moves the camera to the part', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A tap shows the label on a phone')
    await openKit(page)
    const start = await picture(page)
    const { x, y } = await middle(page)
    await page.mouse.click(x, y)
    expect(changed(start, await settle(page))).toBeGreaterThan(0.05)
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
  }
  for (const [name, query] of Object.entries(SHOTS)) {
    test(name, async ({ page }) => {
      await openKit(page, `still=1&${query}`)
      await shoot(page, name)
    })
  }
})
