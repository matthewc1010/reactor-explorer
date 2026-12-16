/**
 * Step 1.2: the design system, on the dev page /dev/ui.
 * Tested against the acceptance criteria in ROADMAP.md and section 4 of docs/SPEC.md.
 *
 * Two criteria cannot be tested from the outside: that colours and sizes come from one set of tokens,
 * and that the charts update without a re-render of the page. Both need a read of the code.
 *
 * SHOTS. Run with SHOTS_DIR=<folder>. Each is taken at 1440 x 900 (desktop) and 390 x 844 (phone).
 * A shot only counts once somebody has opened it and looked.
 *
 * Judged in every shot: looks designed for this site and not like a template, easy to read at a
 * glance, thin lines, calm, nothing cluttered.
 *
 *  1. 1.2-panel            The control panel (the open sheet on the phone). The SCRAM button stands out,
 *                          readouts line up, and it is clear that there is more below.
 *  2. 1.2-panel-lower      The same, scrolled to the sliders and the reset button.
 *  3. 1.2-warning          Amber: the readout and the banner say the same thing.
 *  4. 1.2-scram            After a SCRAM: the state is clear, and the button no longer invites a press.
 *  5. 1.2-sheet-closed     Phone only. The SCRAM button in the closed sheet header.
 *  6. 1.2-charts           After 65 seconds: the line fills the chart, and the scale can be read.
 *  7. 1.2-readouts         Amber and red differ from each other, from normal and from sodium amber.
 *  8. 1.2-banner           The states differ in shape and words, not only in colour.
 *  9. 1.2-sliders          The handle, the normal mark and the "now" arrow do not get mixed up.
 * 10. 1.2-buttons          On, off, running and not available look different.
 * 11. 1.2-colours          Warning against liquid sodium, and danger against heat pipes.
 * 12. 1.2-glass            Thin edge and a slight blur, and the text on it is easy to read.
 */
import { expect, type Locator, type Page, test } from '@playwright/test'
import { changed, colouredColumns, pixelsOf, textContrast } from './support/colour'
import {
  boxOnScreen,
  open,
  shoot,
  SHOTS_DIR,
  sidewaysProblems,
  touchDrag,
  watchProblems,
} from './support/page'

// ---------------------------------------------------------------------------------------------
// Names on the page. Change these to match the page, not the tests below.
// ---------------------------------------------------------------------------------------------
const SECTIONS = {
  panel: 'Control panel',
  charts: 'Trend charts',
  readouts: 'Readouts',
  banner: 'Status banner',
  sliders: 'Sliders',
  buttons: 'Buttons and switches',
  colours: 'Colours',
  glass: 'Type and glass',
}
const PANEL = 'Controls'
const SCRAM = 'SCRAM'
const SHUT_DOWN = /shut down/i
const RESET = /reset/i
const RODS = 'Control rods withdrawn'
const SLIDER = 'At its normal setting'
const HALF_STEPS = 'Half steps'
const DISABLED_SLIDER = 'Not available'
const RUN_SIGNAL = 'Run the sample signal'
// ---------------------------------------------------------------------------------------------

async function openKit(page: Page): Promise<string[]> {
  const problems = watchProblems(page)
  await open(page, '/dev/ui')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return problems
}

function section(page: Page, name: string): Locator {
  return page.getByRole('heading', { name, exact: true }).locator('..')
}

function panel(page: Page): Locator {
  return page.getByRole('complementary', { name: PANEL })
}

function sheetButton(page: Page): Locator {
  return panel(page).getByRole('button', { name: PANEL, exact: true })
}

/** On the phone the panel is a sheet that has to be opened first. */
async function openPanel(page: Page, isMobile: boolean): Promise<void> {
  await panel(page).scrollIntoViewIfNeeded()
  if (isMobile) await sheetButton(page).tap()
  await expect(panel(page).getByText('Thermal power')).toBeVisible()
  await page.waitForTimeout(500)
}

/** The slider and the text around it: its label, number, unit and help. */
function sliderBox(slider: Locator): Locator {
  return slider.locator('xpath=ancestor::*[.//p][1]')
}

async function valueOf(slider: Locator): Promise<number> {
  return Number(await slider.inputValue())
}

/** A point on the track, from 0 (left) to 1 (right). */
async function pointOn(slider: Locator, share: number) {
  await slider.scrollIntoViewIfNeeded()
  const box = (await slider.boundingBox())!
  return { x: box.x + box.width * share, y: box.y + box.height / 2 }
}

test('the page loads with every part, no errors and no sideways scrolling', async ({ page }) => {
  const problems = await openKit(page)
  for (const name of Object.values(SECTIONS)) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await page.waitForTimeout(2_000)
  expect(await sidewaysProblems(page)).toEqual([])
  expect(problems).toEqual([])
})

test.describe('slider', () => {
  test('shows its label, value, unit and help, and reads them out', async ({ page }) => {
    await openKit(page)
    const sliders = section(page, SECTIONS.sliders).getByRole('slider')
    expect(await sliders.count()).toBeGreaterThan(4)
    for (const slider of await sliders.all()) {
      const box = sliderBox(slider)
      const label = await slider.evaluate((input: HTMLInputElement) => input.labels![0]!.innerText)
      const seen = await box.innerText()
      const spoken = (await slider.getAttribute('aria-valuetext')) ?? ''
      expect(seen, label).toContain(label.trim())
      expect(seen, label).toContain(await slider.inputValue())
      expect(spoken, label).toContain(await slider.inputValue())
      if (!/no unit/i.test(label)) {
        expect(seen, `${label}: unit on screen`).toMatch(/%|°C/)
        expect(spoken, `${label}: unit read out`).toMatch(/percent|degrees/)
      }
      await expect(slider, `${label}: help text`).toHaveAccessibleDescription(/\w+ \w+ \w+/)
    }
  })

  test('works with the keyboard', async ({ page }) => {
    await openKit(page)
    const slider = page.getByRole('slider', { name: SLIDER })
    const press = async (key: string) => {
      await page.keyboard.press(key)
      const value = await valueOf(slider)
      await expect(sliderBox(slider)).toContainText(String(value))
      await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${value}\\b`))
      return value
    }
    await slider.focus()
    const start = await valueOf(slider)
    expect(await press('ArrowRight')).toBe(start + 1)
    expect(await press('ArrowUp')).toBe(start + 2)
    expect(await press('ArrowLeft')).toBe(start + 1)
    expect(await press('ArrowDown')).toBe(start)
    expect(await press('PageDown')).toBeLessThan(start - 1)
    expect(await press('Home')).toBe(0)
    expect(await press('End')).toBe(100)

    const half = page.getByRole('slider', { name: HALF_STEPS })
    await half.focus()
    await page.keyboard.press('ArrowRight')
    expect(await valueOf(half)).toBe(286)
    await expect(sliderBox(half), 'keeps its decimal').toContainText('286.0')
  })

  test('shows when the keyboard is on it', async ({ page }) => {
    await openKit(page)
    const slider = page.getByRole('slider', { name: SLIDER })
    await slider.scrollIntoViewIfNeeded()
    const before = await pixelsOf(page, slider)
    await page.getByRole('slider', { name: SLIDER }).focus()
    await page.keyboard.press('Shift')
    await page.waitForTimeout(300)
    expect(changed(before, await pixelsOf(page, slider))).toBeGreaterThan(0.005)
  })

  test('works with the mouse', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Desktop only')
    await openKit(page)
    const slider = page.getByRole('slider', { name: SLIDER })
    const from = await pointOn(slider, 0.7)
    const to = await pointOn(slider, 0.25)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 6 })
    await page.mouse.up()
    expect(Math.abs((await valueOf(slider)) - 25), 'after a drag').toBeLessThan(4)
    const click = await pointOn(slider, 0.6)
    await page.mouse.click(click.x, click.y)
    expect(Math.abs((await valueOf(slider)) - 60), 'after a click on the track').toBeLessThan(4)
  })

  test('works with a finger', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone only')
    await openKit(page)
    const slider = page.getByRole('slider', { name: SLIDER })
    const handle = await pointOn(slider, 0.69)
    await touchDrag(page, handle, await pointOn(slider, 0.25))
    expect(Math.abs((await valueOf(slider)) - 25), 'after a drag').toBeLessThan(5)
    const tap = await pointOn(slider, 0.6)
    await page.touchscreen.tap(tap.x, tap.y)
    expect(Math.abs((await valueOf(slider)) - 60), 'after a tap on the track').toBeLessThan(5)
    const box = (await slider.boundingBox())!
    expect(box.height, 'room for a finger').toBeGreaterThanOrEqual(40)
  })

  test('cannot be changed when it is not available', async ({ page }) => {
    await openKit(page)
    const slider = page.getByRole('slider', { name: DISABLED_SLIDER })
    await expect(slider).toBeDisabled()
    const before = await valueOf(slider)
    const point = await pointOn(slider, 0.9)
    await page.mouse.click(point.x, point.y)
    expect(await valueOf(slider)).toBe(before)
  })

  for (const where of ['handle', 'track'] as const) {
    test(`scrolling the open sheet from a slider's ${where} keeps its value`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'Phone only')
      await openKit(page)
      await openPanel(page, true)
      const slider = panel(page).getByRole('slider', { name: RODS })
      for (const byY of [-160, 160]) {
        await slider.evaluate((element) => element.scrollIntoView({ block: 'center' }))
        await page.waitForTimeout(300)
        const value = await valueOf(slider)
        const from = await pointOn(slider, where === 'handle' ? 0.69 : 0.3)
        const before = (await slider.boundingBox())!.y
        // A thumb does not move in a perfectly straight line.
        await touchDrag(page, from, { x: from.x + 12, y: from.y + byY })
        await page.waitForTimeout(700)
        expect(await valueOf(slider), `value after a scroll by ${byY}`).toBe(value)
        const moved = (await slider.boundingBox())!.y - before
        expect(Math.sign(moved), `the sheet scrolled by ${moved}`).toBe(Math.sign(byY))
        expect(Math.abs(moved)).toBeGreaterThan(40)
      }
    })
  }
})

test.describe('readouts', () => {
  test('amber and red also have words and a symbol', async ({ page }) => {
    await openKit(page)
    const states = [
      { name: 'Amber, high', word: 'High' },
      { name: 'Red, high', word: 'Too high' },
      { name: 'Amber, low', word: 'Low' },
      { name: 'Red, low', word: 'Too low' },
    ]
    const area = section(page, SECTIONS.readouts)
    for (const style of [0, 1]) {
      for (const { name, word } of states) {
        const row = area
          .getByRole('button', { name, exact: true })
          .nth(style)
          .locator('..')
          .locator('..')
        await expect(row.getByText(word, { exact: true }), `${name}, style ${style}`).toBeVisible()
        expect(await row.locator('svg:visible').count(), `${name}: symbol`).toBeGreaterThan(0)
      }
    }
  })

  test('an explanation opens by mouse, finger and keyboard', async ({ page, isMobile }) => {
    await openKit(page)
    await openPanel(page, isMobile)
    const button = panel(page).getByRole('button', { name: 'Reactivity' })
    const help = panel(page).getByText(/power rises/i)
    await expect(help).toBeHidden()
    await (isMobile ? button.tap() : button.click())
    await expect(help).toBeVisible()
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(help).toBeHidden()
    await page.keyboard.press('Space')
    await expect(help).toBeVisible()
  })
})

test.describe('trend chart', () => {
  function chart(page: Page): Locator {
    return section(page, SECTIONS.charts).getByRole('img').first()
  }

  function spans(page: Page): Locator {
    return section(page, SECTIONS.charts).getByText(/^Last \d/)
  }

  test('moves while the signal runs and stops when it is paused', async ({ page }) => {
    await openKit(page)
    await chart(page).scrollIntoViewIfNeeded()
    await page.waitForTimeout(3_000)
    const before = await pixelsOf(page, chart(page))
    await page.waitForTimeout(2_000)
    const running = await pixelsOf(page, chart(page))
    expect(changed(before, running), 'running').toBeGreaterThan(0.0005)
    await page.getByRole('switch', { name: RUN_SIGNAL }).click()
    await page.waitForTimeout(500)
    const paused = await pixelsOf(page, chart(page))
    await page.waitForTimeout(2_000)
    expect(changed(paused, await pixelsOf(page, chart(page))), 'paused').toBe(0)
  })

  test('shows the last 60 seconds of real time', async ({ page }) => {
    test.setTimeout(120_000)
    await openKit(page)
    const started = Date.now()
    await chart(page).scrollIntoViewIfNeeded()
    await expect(chart(page)).toHaveAccessibleName(/trend/i)
    // The right edge of the line is now, so its length tells how long it covers.
    const lineLength = async () => {
      const { first, last } = colouredColumns(await pixelsOf(page, chart(page)))
      return last - first
    }
    await page.waitForTimeout(30_000 - (Date.now() - started))
    const half = await lineLength()
    await page.waitForTimeout(62_000 - (Date.now() - started))
    const full = await lineLength()
    await page.waitForTimeout(80_000 - (Date.now() - started))
    const later = await lineLength()
    const numbers = `30 s ${half.toFixed(3)}, 62 s ${full.toFixed(3)}, 80 s ${later.toFixed(3)}`
    expect(half / full, numbers).toBeGreaterThan(0.45)
    expect(half / full, numbers).toBeLessThan(0.58)
    expect(Math.abs(later - full), `it stops growing: ${numbers}`).toBeLessThan(0.02)
    for (const text of await spans(page).allInnerTexts()) expect(text).toMatch(/^Last (5\d|60) s$/)
  })

  test('says how much simulated time it covers', async ({ page }) => {
    test.setTimeout(180_000)
    await openKit(page)
    const minutesShown = async () => {
      const text = await spans(page).first().innerText()
      const [, number, unit] = text.match(/^Last ([\d.]+) (s|min|h)$/)!
      return Number(number) * { s: 1 / 60, min: 1, h: 60 }[unit as 's' | 'min' | 'h']
    }
    for (const [name, minutes] of [
      ['Ten times faster', 10],
      ['Sixty times faster', 60],
    ] as const) {
      await page.getByRole('switch', { name }).click()
      // Software drawing can slow the simulation down a little, so allow some slack.
      await expect.poll(minutesShown, { timeout: 75_000 }).toBeGreaterThan(minutes * 0.8)
      await page.waitForTimeout(3_000)
      expect(await minutesShown()).toBeLessThanOrEqual(minutes)
    }
  })
})

test.describe('SCRAM, reset and the status banner', () => {
  const state = (page: Page) => panel(page).getByRole('status').or(panel(page).getByRole('alert'))

  async function expectState(page: Page, words: RegExp, timeout = 20_000): Promise<void> {
    await expect(state(page).filter({ hasText: words })).toBeVisible({ timeout })
  }

  for (const how of ['press', 'Enter', 'Space'] as const) {
    test(`SCRAM works by ${how}, and reset goes back to normal`, async ({ page, isMobile }) => {
      const problems = await openKit(page)
      await openPanel(page, isMobile)
      await expectState(page, /normal/i)
      const scram = panel(page).getByRole('button', { name: SCRAM })
      const power = panel(page)
        .getByText('Power level')
        .locator('xpath=ancestor::*[contains(., "%")][1]')
      const percent = async () => parseFloat((await power.innerText()).match(/[\d.]+/)![0])
      expect(await percent()).toBeGreaterThan(90)

      if (how === 'press') await (isMobile ? scram.tap() : scram.click())
      else {
        await scram.focus()
        await page.keyboard.press(how)
      }
      await expectState(page, SHUT_DOWN)
      const done = panel(page).getByRole('button', { name: SHUT_DOWN })
      await expect(done).toBeVisible()
      await expect(done).toBeDisabled()
      await expect.poll(percent, { timeout: 15_000 }).toBeLessThan(15)

      const reset = panel(page).getByRole('button', { name: RESET })
      await (isMobile ? reset.tap() : reset.click())
      await expectState(page, /normal/i)
      await expect(scram).toBeEnabled()
      await expect.poll(percent).toBeGreaterThan(90)
      expect(problems).toEqual([])
    })
  }

  test('SCRAM works in the closed sheet, and the sheet stays closed', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Phone only')
    await openKit(page)
    await panel(page).scrollIntoViewIfNeeded()
    const scram = panel(page).getByRole('button', { name: SCRAM })
    await expect(scram).toBeInViewport({ ratio: 1 })
    const box = (await scram.boundingBox())!
    expect(box.height, 'room for a finger').toBeGreaterThanOrEqual(44)
    await scram.tap()
    await expect(panel(page).getByRole('button', { name: SHUT_DOWN })).toBeVisible()
    await expect(sheetButton(page)).toHaveAttribute('aria-expanded', 'false')
    await sheetButton(page).tap()
    await expectState(page, SHUT_DOWN)
  })

  test('a swipe that starts on SCRAM does not shut the reactor down', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Phone only')
    await openKit(page)
    await panel(page).scrollIntoViewIfNeeded()
    const scram = panel(page).getByRole('button', { name: SCRAM })
    const box = await boxOnScreen(page, scram)
    const from = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    await touchDrag(page, from, { x: from.x, y: from.y - 160 })
    await page.waitForTimeout(500)
    await expect(scram).toBeEnabled()
  })

  test('a warning comes on in the readout and the banner, and clears again', async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(90_000)
    await openKit(page)
    await openPanel(page, isMobile)
    const rods = panel(page).getByRole('slider', { name: RODS })
    const word = panel(page)
      .getByText(/^(High|Too high)$/)
      .first()
    await expect(word).toBeHidden()
    await rods.focus()
    await page.keyboard.press('End')
    await expect(word).toBeVisible({ timeout: 20_000 })
    await expectState(page, /warning|danger/i)
    await page.keyboard.press('Home')
    await expectState(page, /^\s*normal/i, 40_000)
    await expect(word).toBeHidden()
    // It must not flicker: once clear, it stays clear.
    for (let look = 0; look < 10; look++) {
      await page.waitForTimeout(300)
      expect(await word.isVisible(), 'the warning came back').toBe(false)
    }
  })
})

test.describe('toggle and buttons', () => {
  test('the toggle works by mouse and keyboard, and says on or off', async ({ page }) => {
    await openKit(page)
    const toggle = page.getByRole('switch', { name: RUN_SIGNAL })
    const row = toggle.locator('..')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await expect(row).toContainText('On')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(row).toContainText('Off')
    await toggle.focus()
    await page.keyboard.press('Space')
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
  })

  test('buttons that are not available look and act that way', async ({ page }) => {
    await openKit(page)
    const area = section(page, SECTIONS.buttons)
    const off = area.getByRole('button', { name: 'Button, not available' })
    await expect(off).toBeDisabled()
    const style = (button: Locator) =>
      button.evaluate((element) => {
        const { color, borderStyle } = getComputedStyle(element)
        return `${color} ${borderStyle}`
      })
    expect(await style(off)).not.toBe(
      await style(area.getByRole('button', { name: 'Button', exact: true })),
    )
  })
})

test('the glass panel lets light through and blurs what is behind it', async ({ page }) => {
  await openKit(page)
  const glass = page.getByRole('heading', { name: 'Glass panel' }).locator('..')
  const style = await glass.evaluate((element) => {
    const { backdropFilter, backgroundColor } = getComputedStyle(element)
    return { backdropFilter, backgroundColor }
  })
  expect(style.backdropFilter).toContain('blur')
  expect(style.backgroundColor).toMatch(/0?\.\d+\)$/)
})

test.describe('contrast', () => {
  for (const address of [
    '/dev/ui',
    '/',
    '/reactor/pwr',
    '/reactor/floating',
    '/compare',
    '/nowhere',
  ]) {
    test(`text on ${address} is at least 4.5 to 1`, async ({ page, isMobile }) => {
      await open(page, address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      if (address === '/dev/ui') await openPanel(page, isMobile)
      const { measured, unknown } = await textContrast(page)
      expect(measured.length).toBeGreaterThan(5)
      const lowest = Math.min(...measured.map((item) => item.ratio))
      test.info().annotations.push({
        type: 'contrast',
        description: `${measured.length} texts, lowest ${lowest}. Not measured: ${unknown.join(' | ')}`,
      })
      expect(measured.filter((item) => item.ratio < 4.5)).toEqual([])
    })
  }
})

test.describe('reduced motion', () => {
  /** How long the styles of the page let anything animate, in seconds. */
  async function longestMotion(page: Page): Promise<number> {
    return page.evaluate(() => {
      const seconds = (list: string) =>
        Math.max(...list.split(',').map((item) => parseFloat(item) * (/ms/.test(item) ? 0.001 : 1)))
      let longest = 0
      for (const element of document.querySelectorAll('*')) {
        const style = getComputedStyle(element)
        longest = Math.max(longest, seconds(style.transitionDuration))
        if (style.animationName !== 'none') {
          longest = Math.max(longest, seconds(style.animationDuration))
        }
      }
      return longest
    })
  }

  test('transitions are turned off', async ({ page }) => {
    await openKit(page)
    const normal = await longestMotion(page)
    expect(normal, 'there is some motion to turn off').toBeGreaterThan(0.05)
    expect(normal, 'and it is quick').toBeLessThan(0.6)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await longestMotion(page)).toBeLessThan(0.02)
  })

  test('the sheet opens at once', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone only')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openKit(page)
    await panel(page).scrollIntoViewIfNeeded()
    await sheetButton(page).tap()
    await page.waitForTimeout(60)
    const early = (await panel(page).boundingBox())!
    await page.waitForTimeout(600)
    expect(await panel(page).boundingBox()).toEqual(early)
  })
})

test.describe('shots', () => {
  test.skip(!SHOTS_DIR, 'Set SHOTS_DIR to take the screenshots')

  async function shootSection(page: Page, heading: string, name: string) {
    await section(page, heading).evaluate((element) => {
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 70)
    })
    await page.waitForTimeout(400)
    await shoot(page, '1.2', name)
  }

  test('panel', async ({ page, isMobile }) => {
    test.setTimeout(60_000)
    await openKit(page)
    const centre = () =>
      panel(page).evaluate((element) => element.scrollIntoView({ block: 'center' }))
    await centre()
    if (isMobile) await shoot(page, '1.2', 'sheet-closed')
    await openPanel(page, isMobile)
    await centre()
    await page.waitForTimeout(400)
    await shoot(page, '1.2', 'panel')
    await panel(page).getByRole('button', { name: RESET }).scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
    await shoot(page, '1.2', 'panel-lower')
    const rods = panel(page).getByRole('slider', { name: RODS })
    await rods.focus()
    await page.keyboard.press('End')
    await expect(
      panel(page)
        .getByText(/^(High|Too high)$/)
        .first(),
    ).toBeVisible({ timeout: 20_000 })
    await panel(page)
      .getByText('Thermal power')
      .evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await centre()
    await page.waitForTimeout(400)
    await shoot(page, '1.2', 'warning')
    await panel(page).getByRole('button', { name: SCRAM }).click()
    await page.waitForTimeout(3_000)
    await shoot(page, '1.2', 'scram')
  })

  test('charts', async ({ page }) => {
    test.setTimeout(120_000)
    await openKit(page)
    await page.waitForTimeout(65_000)
    await shootSection(page, SECTIONS.charts, 'charts')
  })

  test('the other sections', async ({ page }) => {
    await openKit(page)
    await shootSection(page, SECTIONS.readouts, 'readouts')
    await shootSection(page, SECTIONS.banner, 'banner')
    await shootSection(page, SECTIONS.sliders, 'sliders')
    await shootSection(page, SECTIONS.buttons, 'buttons')
    await shootSection(page, SECTIONS.colours, 'colours')
    await shootSection(page, SECTIONS.glass, 'glass')
  })
})
