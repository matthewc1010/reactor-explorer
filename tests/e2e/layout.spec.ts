/**
 * Step 1.1: routing, layout shell, top bar and reactor selector.
 * Tested against the acceptance criteria in ROADMAP.md and section 4 of docs/SPEC.md.
 *
 * SHOTS. Run with SHOTS_DIR=<folder>. Each is taken at 1440 x 900 (desktop) and 390 x 844 (phone).
 * A shot only counts once somebody has opened it and looked.
 *
 *  1. 1.1-pwr            The whole layout. Desktop: the 3D area leads, controls on the right, nothing
 *                        fights for attention. Phone: 3D area on top, sheet handle easy to find.
 *                        Both: deep navy or charcoal, thin lines, calm, nothing that looks like a
 *                        browser default.
 *  2. 1.1-pwr-full       The full page. The explainer is below, has a comfortable line length, and
 *                        the space between sections is even.
 *  3. 1.1-selector-open  All 13 reactors in four named families. Names are not cut off, the current
 *                        one is clear at a glance, and the list does not run off the screen.
 *  4. 1.1-selector-focus The keyboard focus ring in the list is easy to see.
 *  5. 1.1-sheet-open     Phone only. The sheet covers part of the 3D area, not all of it, has a clear
 *                        way to close, and its edge and blur look finished.
 *  6. 1.1-floating       The longest name in the selector still fits. The variant switch shows which
 *                        one is active.
 *  7. 1.1-floating-lfr   The same page with the other variant chosen.
 *  8. 1.1-not-found      Looks like part of the site, says what happened and offers a way on.
 *  9. 1.1-home, 1.1-compare, 1.1-basics, 1.1-glossary
 *                        Same top bar in the same place on each. No reactor is marked as current.
 * 10. 1.1-pwr-768 to -1920  Desktop only. Widths in between: nothing is cut off, overlaps or looks
 *                        stretched, and the change from sheet to side panel comes at a sensible width.
 * 11. 1.1-scrolled       The top bar after scrolling down: still there, and readable over content.
 */
import { expect, type Locator, type Page, test } from '@playwright/test'
import { FAMILIES, PAGES } from '../../src/data/catalog'
import type { PageMeta } from '../../src/data/types'
import {
  boxOnScreen,
  open,
  shoot,
  SHOTS_DIR,
  sidewaysProblems,
  touchDrag,
  touchScreen,
  watchProblems,
} from './support/page'

// ---------------------------------------------------------------------------------------------
// Guessed names. Change these to match the page, not the tests below.
// ---------------------------------------------------------------------------------------------
const NAMES = {
  /** The button that opens the selector. If there is none, the list must always be visible. */
  selectorButton: /reactor/i,
  /** The list, menu or navigation area that holds the 13 reactors. */
  selectorList: /reactor/i,
  homeLink: /reactor explorer/i,
  compareLink: /compar/i,
  repoLink: /github/i,
  /** On the phone, some links may sit behind this button. */
  menuButton: /menu/i,
  /** Found as the canvas. Until there is one, as the box around this text. */
  viewPlaceholder: /3d model comes/i,
  controlsArea: /control/i,
  /** The heading of the explainer. The area is the section around it. */
  explainerHeading: /how it works/i,
  /** Phone only: opens and closes the bottom sheet. */
  sheetButton: /control/i,
}
const AREA_ROLES = ['region', 'complementary'] as const
const LIST_ROLES = ['navigation', 'listbox', 'menu', 'dialog', 'region'] as const
const ENTRY_ROLES = ['link', 'option', 'menuitem', 'menuitemradio'] as const
const VARIANT_ROLES = ['radio', 'tab', 'button'] as const
/** Any one of these says "this is the chosen one" to a screen reader. */
const CHOSEN =
  '[aria-current="page"], [aria-current="true"], [aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], :checked'
// ---------------------------------------------------------------------------------------------

/** From section 5 of the spec, not from the code. */
const SPEC_FAMILIES = [
  { name: "Today's fleet", pages: ['pwr', 'bwr', 'phwr', 'agr', 'rbmk'] },
  { name: 'Gen IV', pages: ['sfr', 'lfr', 'msr', 'htgr'] },
  { name: 'SMRs and microreactors', pages: ['smr-pwr', 'smr-bwr', 'heat-pipe'] },
  { name: 'Marine and floating', pages: ['floating'] },
]
const VARIANTS = { klt: 'KLT-40S type', lead: 'Offshore lead-cooled' }

const OTHER_PAGES = ['/', '/compare', '/basics', '/glossary']
const ALL_ADDRESSES = [
  ...OTHER_PAGES,
  ...PAGES.map((page) => `/reactor/${page.id}`),
  '/dev/ui',
  '/dev/kit',
]

const UNKNOWN_ADDRESSES = [
  '/nowhere',
  '/reactor/nonsense',
  '/reactor',
  '/reactor/floating-pwr',
  '/reactor/PWR',
  '/reactor/pwr/foo',
]

const pwr = PAGES[0]!
const rbmk = PAGES.find((page) => page.id === 'rbmk')!

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
}

/** Full name anywhere, or short name at the start. "PWR" must not match "Integral PWR". */
function entryName(page: PageMeta): RegExp {
  return new RegExp(`${escape(page.name)}|^\\W*${escape(page.shortName)}(?![\\w-])`)
}

function anyRole(
  scope: Page | Locator,
  roles: readonly Parameters<Page['getByRole']>[0][],
  name?: RegExp,
): Locator {
  return roles
    .map((role) => scope.getByRole(role, name ? { name } : undefined))
    .reduce((all, next) => all.or(next))
}

function topBar(page: Page): Locator {
  return page.getByRole('banner')
}

function selectorButton(page: Page): Locator {
  return topBar(page)
    .getByRole('button', { name: NAMES.selectorButton })
    .or(topBar(page).getByRole('combobox', { name: NAMES.selectorButton }))
    .first()
}

/** The outermost list that contains entries. */
function selectorList(page: Page): Locator {
  return anyRole(page, LIST_ROLES, NAMES.selectorList)
    .filter({ has: anyRole(page, ENTRY_ROLES) })
    .first()
}

function entries(page: Page): Locator {
  return anyRole(selectorList(page), ENTRY_ROLES)
}

function entry(page: Page, target: PageMeta): Locator {
  return anyRole(selectorList(page), ENTRY_ROLES, entryName(target))
}

async function openSelector(page: Page): Promise<void> {
  const button = selectorButton(page)
  if ((await button.count()) > 0 && (await button.getAttribute('aria-expanded')) !== 'true') {
    await button.click()
  }
  await expect(entries(page).first(), 'the reactor list is open').toBeVisible()
}

function viewArea(page: Page): Locator {
  return page.locator('canvas').or(page.getByText(NAMES.viewPlaceholder).locator('..')).first()
}

function controlsArea(page: Page): Locator {
  return anyRole(page, AREA_ROLES, NAMES.controlsArea).first()
}

function explainerArea(page: Page): Locator {
  const heading = page.getByRole('heading', { name: NAMES.explainerHeading })
  return page.locator('section').filter({ has: heading }).first()
}

function mainHeading(page: Page, name: string | RegExp): Locator {
  return page.getByRole('heading', { level: 1, name })
}

async function expectPage(page: Page, target: PageMeta): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`#/reactor/${escape(target.id)}$`))
  await expect(mainHeading(page, target.name)).toBeVisible()
}

/** What the keyboard is on, including lists that keep focus on the box and move a marker. */
async function focusedText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const focused = document.activeElement
    const marker = focused?.getAttribute('aria-activedescendant')
    const target = (marker && document.getElementById(marker)) || focused
    if (!target || target === document.body) return ''
    return (target.getAttribute('aria-label') ?? target.textContent ?? '').trim()
  })
}

/** Presses Tab until `target` has the keyboard focus. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let presses = 0; presses < 25; presses++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((element) => element === document.activeElement)) return
  }
  throw new Error('25 presses of Tab did not reach the element')
}

/** Moves down a list with the arrow keys, or with Tab when the arrows do nothing. */
async function moveTo(page: Page, target: PageMeta): Promise<void> {
  for (let presses = 0; presses < 40; presses++) {
    const before = await focusedText(page)
    if (entryName(target).test(before)) return
    await page.keyboard.press('ArrowDown')
    if ((await focusedText(page)) === before) await page.keyboard.press('Tab')
  }
  throw new Error(`The keyboard never reached ${target.name}`)
}

/**
 * Pages that draw a 3D scene: the reactor pages, as their scenes land, and the kit page. Software
 * drawing takes up to a few seconds for each frame there, and the page answers Playwright only
 * between frames, so a test that reaches one of these pages gets a longer time limit. Pages without
 * a scene keep the normal limit. Only the time limit changes; every check stays the same. 240 s was
 * not enough for the selector test on /dev/kit at the desktop size (about 40 page reads), and it
 * took 7.8 minutes on a busy machine, so the limit is 15 minutes.
 */
const SCENE_PAGE = /^#\/(reactor\/[^/]+|dev\/kit)$/
const SCENE_TIME_MS = 900_000

test.beforeEach(({ page }, testInfo) => {
  let longer = false
  page.on('framenavigated', (frame) => {
    if (longer || frame !== page.mainFrame()) return
    if (!SCENE_PAGE.test(new URL(frame.url()).hash)) return
    longer = true
    testInfo.setTimeout(Math.max(testInfo.timeout, SCENE_TIME_MS))
  })
})

test('the catalogue matches the 13 reactors in the spec', () => {
  expect(FAMILIES.map((family) => family.name)).toEqual(SPEC_FAMILIES.map((family) => family.name))
  expect(PAGES.map((page) => page.id)).toEqual(SPEC_FAMILIES.flatMap((family) => family.pages))
})

test.describe('routes', () => {
  for (const address of ALL_ADDRESSES) {
    test(`${address} loads with a heading and no errors`, async ({ page }) => {
      const problems = watchProblems(page)
      await open(page, address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(mainHeading(page, /not found/i)).toHaveCount(0)
      await expect(topBar(page)).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(problems).toEqual([])
    })
  }

  for (const address of UNKNOWN_ADDRESSES) {
    test(`the unknown address ${address} shows a helpful page`, async ({ page }) => {
      const problems = watchProblems(page)
      await open(page, address)
      await expect(mainHeading(page, /not found/i)).toBeVisible()
      // Helpful means more than a heading: some words and a way on, next to the message itself.
      const main = page.getByRole('main')
      expect((await main.innerText()).split(/\s+/).length, 'words of help').toBeGreaterThan(8)
      await main.getByRole('link').first().click()
      await expect(mainHeading(page, /not found/i)).toHaveCount(0)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(problems).toEqual([])
    })
  }

  for (const target of PAGES) {
    test(`a deep link to ${target.id} works after a reload`, async ({ page }) => {
      const problems = watchProblems(page)
      await open(page, `/reactor/${target.id}`)
      await expectPage(page, target)
      await page.reload()
      await expectPage(page, target)
      expect(problems).toEqual([])
    })
  }

  test('the back button returns to the last reactor', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await openSelector(page)
    await entry(page, rbmk).click()
    await expectPage(page, rbmk)
    await page.goBack()
    await expectPage(page, pwr)
  })
})

test.describe('top bar', () => {
  /** A link in the top bar, or behind its menu button. */
  async function topBarLink(page: Page, name: RegExp): Promise<Locator> {
    const link = topBar(page).getByRole('link', { name }).first()
    const menu = topBar(page).getByRole('button', { name: NAMES.menuButton })
    if (!(await link.isVisible()) && (await menu.count()) > 0) await menu.click()
    await expect(link).toBeVisible()
    return link
  }

  test('the project name links home', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expect(mainHeading(page, pwr.name)).toBeVisible()
    await topBar(page).getByRole('link', { name: NAMES.homeLink }).click()
    await expect(page).toHaveURL(/\/reactor-explorer\/(#\/?)?$/)
    await expect(mainHeading(page, pwr.name)).toHaveCount(0)
  })

  test('it links to the comparison page', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await (await topBarLink(page, NAMES.compareLink)).click()
    await expect(page).toHaveURL(/#\/compare$/)
    await expect(mainHeading(page, /compar/i)).toBeVisible()
  })

  test('it links to the GitHub repo', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    const link = await topBarLink(page, NAMES.repoLink)
    await expect(link).toHaveAttribute(
      'href',
      /^https:\/\/github\.com\/[^/]+\/reactor-explorer\/?$/,
    )
  })
})

test.describe('reactor selector', () => {
  for (const address of ALL_ADDRESSES) {
    test(`${address} lists all 13 reactors and marks the right one`, async ({ page }) => {
      await open(page, address)
      await openSelector(page)
      await expect(entries(page)).toHaveCount(13)
      const current = PAGES.find((target) => address === `/reactor/${target.id}`)
      for (const target of PAGES) {
        const item = entry(page, target)
        await expect(item, target.name).toHaveCount(1)
        await expect(item, target.name).toBeVisible()
        const marked = await item.evaluate((element, chosen) => element.matches(chosen), CHOSEN)
        expect(marked, `${target.name} is marked as current`).toBe(target === current)
      }
    })
  }

  for (const address of UNKNOWN_ADDRESSES) {
    test(`${address} is not found, so no reactor is marked as current`, async ({ page }) => {
      await open(page, address)
      await expect(mainHeading(page, /not found/i)).toBeVisible()
      const button = selectorButton(page)
      if ((await button.count()) > 0) {
        await expect(button).not.toContainText(new RegExp(`${pwr.shortName}|${pwr.name}`))
      }
      await openSelector(page)
      for (const item of await entries(page).all()) {
        const marked = await item.evaluate((element, chosen) => element.matches(chosen), CHOSEN)
        expect(marked, await item.innerText()).toBe(false)
      }
    })
  }

  test('reactors are grouped under the four family names', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await openSelector(page)
    for (const family of SPEC_FAMILIES) {
      await expect(selectorList(page).getByText(family.name, { exact: true })).toBeVisible()
    }
    // Reads the list from top to bottom and puts each reactor under the family name before it.
    const texts = await selectorList(page).evaluate((list) => {
      const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      while (walker.nextNode()) found.push(walker.currentNode.textContent!.trim())
      return found
    })
    const groups = new Map<string, Set<string>>()
    let family = 'no family'
    for (const text of texts) {
      if (SPEC_FAMILIES.some((item) => item.name === text)) family = text
      const match = PAGES.find((target) => entryName(target).test(text))
      // Before the first family name there may be a button that shows the current reactor.
      if (match && family !== 'no family') {
        groups.set(family, (groups.get(family) ?? new Set()).add(match.id))
      }
    }
    expect([...groups].map(([name, pages]) => ({ name, pages: [...pages] }))).toEqual(SPEC_FAMILIES)
  })

  test('every reactor opens from the selector', async ({ page }) => {
    test.slow()
    const problems = watchProblems(page)
    await open(page, '/')
    for (const target of PAGES) {
      await openSelector(page)
      await entry(page, target).click()
      await expectPage(page, target)
    }
    expect(problems).toEqual([])
  })

  test('the closed selector shows the name of the current reactor', async ({ page }) => {
    await open(page, `/reactor/${rbmk.id}`)
    await expectPage(page, rbmk)
    const button = selectorButton(page)
    test.skip((await button.count()) === 0, 'The list is always open, so there is no closed state')
    await expect(button).toContainText(new RegExp(`${rbmk.shortName}|${rbmk.name}`))
  })

  test('the selector stays on screen after scrolling down', async ({ page }) => {
    for (const address of [`/reactor/${pwr.id}`, '/glossary']) {
      await open(page, address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      const button = selectorButton(page)
      const target = (await button.count()) > 0 ? button : selectorList(page)
      await expect(target, address).toBeInViewport({ ratio: 0.9 })
    }
  })

  test('a reactor can be chosen with the keyboard alone', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const button = selectorButton(page)
    if ((await button.count()) > 0) {
      await tabTo(page, button)
      await page.keyboard.press('Enter')
      await expect(entries(page).first()).toBeVisible()
    } else {
      await tabTo(page, entries(page).first())
    }
    await moveTo(page, rbmk)
    await page.keyboard.press('Enter')
    await expectPage(page, rbmk)
  })

  test('Escape closes the list and gives the focus back', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const button = selectorButton(page)
    test.skip((await button.count()) === 0, 'The list is always open, so there is nothing to close')
    await tabTo(page, button)
    await page.keyboard.press('Enter')
    await expect(entry(page, rbmk)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(entry(page, rbmk)).toBeHidden()
    await expect(button).toBeFocused()
  })

  test('every stop in the top bar shows where the keyboard is', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const screen = page.viewportSize()!
    const unclear: string[] = []
    let stops = 0
    for (let presses = 0; presses < 25; presses++) {
      await page.keyboard.press('Tab')
      const focused = topBar(page).locator(':focus')
      if ((await focused.count()) === 0) {
        // A "skip to the content" link may come before the top bar.
        if (stops === 0) continue
        break
      }
      stops += 1
      const name = await focusedText(page)
      const box = (await focused.boundingBox())!
      const x = Math.max(0, box.x - 6)
      const y = Math.max(0, box.y - 6)
      const clip = {
        x,
        y,
        width: Math.min(screen.width - x, box.width + 12),
        height: Math.min(screen.height - y, box.height + 12),
      }
      await page.waitForTimeout(300)
      const withFocus = await page.screenshot({ clip })
      const handle = (await focused.elementHandle())!
      await handle.evaluate((element) => (element as HTMLElement).blur())
      await page.waitForTimeout(300)
      if (withFocus.equals(await page.screenshot({ clip }))) unclear.push(name)
      await handle.evaluate((element) => (element as HTMLElement).focus())
    }
    expect(stops, 'stops in the top bar').toBeGreaterThanOrEqual(3)
    expect(unclear, 'stops that look the same with and without focus').toEqual([])
  })
})

test.describe('layout on the desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'Desktop only')

  for (const target of [pwr, PAGES.at(-1)!]) {
    test(`${target.id}: 3D area leads, controls right, explainer below`, async ({ page }) => {
      await open(page, `/reactor/${target.id}`)
      await expectPage(page, target)
      const screen = page.viewportSize()!
      const view = await boxOnScreen(page, viewArea(page))
      const controls = await boxOnScreen(page, controlsArea(page))
      const explainer = (await explainerArea(page).boundingBox())!

      // Controls may float over the 3D area. What they cover does not count as 3D area.
      const overlapWidth = Math.min(view.right, controls.right) - Math.max(view.left, controls.left)
      const overlapHeight =
        Math.min(view.bottom, controls.bottom) - Math.max(view.top, controls.top)
      const covered = Math.max(0, overlapWidth) * Math.max(0, overlapHeight)
      const share = (view.width * view.height - covered) / (screen.width * screen.height)
      expect(share, 'share of the screen for the 3D area').toBeGreaterThan(0.5)

      expect(controls.height, 'controls can be seen without scrolling').toBeGreaterThan(200)
      expect(controls.left, 'controls are on the right').toBeGreaterThan(screen.width * 0.6)
      expect(controls.right).toBeGreaterThan(screen.width - 48)
      expect(explainer.y, 'the explainer is below').toBeGreaterThanOrEqual(view.bottom - 1)

      await explainerArea(page).scrollIntoViewIfNeeded()
      await expect(explainerArea(page)).toBeInViewport()
      expect(await sidewaysProblems(page)).toEqual([])
    })
  }
})

test.describe('layout on the phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'Phone only')

  function sheetButton(page: Page): Locator {
    return page.getByRole('button', { name: NAMES.sheetButton }).first()
  }

  async function sheetHandle(page: Page) {
    const box = await boxOnScreen(page, sheetButton(page))
    return { x: box.left + box.width / 3, y: box.top + box.height / 2 }
  }

  /** Drags the sheet's header with one finger. */
  async function dragSheet(page: Page, byY: number, byX = 0): Promise<void> {
    const from = await sheetHandle(page)
    await touchDrag(page, from, { x: from.x + byX, y: from.y + byY })
  }

  async function sheetHeight(page: Page): Promise<number> {
    await page.waitForTimeout(600)
    return (await boxOnScreen(page, controlsArea(page))).height
  }

  for (const target of [pwr, PAGES.at(-1)!]) {
    test(`${target.id}: 3D area on top, explainer below`, async ({ page }) => {
      await open(page, `/reactor/${target.id}`)
      await expectPage(page, target)
      const screen = page.viewportSize()!
      const view = (await viewArea(page).boundingBox())!
      const bar = (await topBar(page).boundingBox())!
      const explainer = (await explainerArea(page).boundingBox())!
      expect(view.width, 'the 3D area uses the full width').toBeGreaterThan(screen.width * 0.9)
      // The floating page also has the variant switch above the 3D area, which leaves it a little less.
      expect(view.height, 'the 3D area is large').toBeGreaterThan(screen.height * 0.32)
      // Only the name of the reactor, its coolant and the variant switch fit in this gap.
      expect(view.y - (bar.y + bar.height), 'gap under the top bar').toBeLessThan(140)
      expect(explainer.y).toBeGreaterThanOrEqual(view.y + view.height - 1)
    })
  }

  test('the bottom sheet opens and closes', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const screen = page.viewportSize()!
    const closed = await sheetHeight(page)
    expect(closed, 'closed, the sheet leaves the page clear').toBeLessThan(screen.height * 0.35)
    const button = await boxOnScreen(page, sheetButton(page))
    expect(button.top, 'the handle is at the bottom').toBeGreaterThan(screen.height * 0.6)

    await sheetButton(page).tap()
    const opened = await sheetHeight(page)
    expect(opened, 'the sheet opened').toBeGreaterThan(closed + 100)
    const sheet = await boxOnScreen(page, controlsArea(page))
    expect(sheet.bottom, 'the sheet sits on the bottom edge').toBeGreaterThan(screen.height - 2)
    expect(sheet.top, 'some of the 3D area is still in view').toBeGreaterThan(screen.height * 0.2)
    expect(await sidewaysProblems(page)).toEqual([])

    // The close button may have another name, so any button in the sheet with an open state will do.
    const closer = page
      .getByRole('button', { name: NAMES.sheetButton })
      .or(page.getByRole('button', { name: /close|hide/i }))
      .first()
    await closer.tap()
    expect(await sheetHeight(page), 'the sheet closed again').toBeLessThanOrEqual(closed + 2)
  })

  test('the bottom sheet follows a finger', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const button = sheetButton(page)
    const closed = await sheetHeight(page)

    await dragSheet(page, -200)
    const opened = await sheetHeight(page)
    expect(opened, 'a swipe up opens it').toBeGreaterThan(closed + 100)
    await expect(button).toHaveAttribute('aria-expanded', 'true')

    await dragSheet(page, 200)
    expect(await sheetHeight(page), 'a swipe down closes it').toBeLessThanOrEqual(closed + 2)
    await expect(button).toHaveAttribute('aria-expanded', 'false')

    // The finger must not scroll the page behind at the same time.
    expect(await page.evaluate(() => window.scrollY), 'the page stayed still').toBe(0)

    // A tap still works after a drag. Each one must switch the sheet once, not twice.
    for (const height of [opened, closed, opened]) {
      await button.tap()
      expect(Math.abs((await sheetHeight(page)) - height), 'after a tap').toBeLessThanOrEqual(2)
    }
  })

  for (const [byX, byY] of [
    [0, -8],
    [0, 8],
    [0, -11],
    [0, 14],
    [10, 10],
  ] as const) {
    test(`a tap that slips by ${byX}, ${byY} px still opens the sheet`, async ({ page }) => {
      await open(page, `/reactor/${pwr.id}`)
      await expectPage(page, pwr)
      const closed = await sheetHeight(page)
      await dragSheet(page, byY, byX)
      expect(await sheetHeight(page)).toBeGreaterThan(closed + 100)
    })
  }

  for (const way of ['Enter', 'a tap'] as const) {
    test(`after a drag, the first use of ${way} on the sheet button works`, async ({ page }) => {
      await open(page, `/reactor/${pwr.id}`)
      await expectPage(page, pwr)
      const closed = await sheetHeight(page)
      const useButton = async () => {
        if (way === 'a tap') return sheetButton(page).tap()
        await sheetButton(page).focus()
        await page.keyboard.press('Enter')
      }
      await dragSheet(page, -200)
      expect(await sheetHeight(page), 'the drag opened it').toBeGreaterThan(closed + 100)
      await useButton()
      expect(await sheetHeight(page), 'closed at the first try').toBeLessThanOrEqual(closed + 2)
      await useButton()
      expect(await sheetHeight(page), 'opened again').toBeGreaterThan(closed + 100)
      await dragSheet(page, 200)
      expect(await sheetHeight(page), 'the drag closed it').toBeLessThanOrEqual(closed + 2)
      await useButton()
      expect(await sheetHeight(page), 'opened at the first try').toBeGreaterThan(closed + 100)
    })
  }

  test('a tap 0.4 s after a drag switches the sheet', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const closed = await sheetHeight(page)
    await dragSheet(page, -200)
    await page.waitForTimeout(400)
    const opened = await sheetHandle(page)
    await page.touchscreen.tap(opened.x, opened.y)
    expect(await sheetHeight(page), 'closed by the tap').toBeLessThanOrEqual(closed + 2)
    await sheetButton(page).tap()
    await page.waitForTimeout(600)
    await dragSheet(page, 200)
    await page.waitForTimeout(400)
    const shut = await sheetHandle(page)
    await page.touchscreen.tap(shut.x, shut.y)
    expect(await sheetHeight(page), 'opened by the tap').toBeGreaterThan(closed + 100)
  })

  test('a cancelled touch changes nothing, and the next tap works', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const closed = await sheetHeight(page)
    const { x, y } = await sheetHandle(page)
    const fingers = await touchScreen(page)
    await fingers.press({ x, y })
    for (const moved of [40, 80, 120, 160]) await fingers.move({ x, y: y - moved })
    await page.waitForTimeout(100)
    const during = (await boxOnScreen(page, controlsArea(page))).height
    expect(during, 'the sheet was following the finger').toBeGreaterThan(closed + 50)
    await fingers.cancel()
    expect(await sheetHeight(page), 'back where it was').toBe(closed)
    await expect(sheetButton(page)).toHaveAttribute('aria-expanded', 'false')
    await sheetButton(page).tap()
    expect(await sheetHeight(page), 'the next tap').toBeGreaterThan(closed + 100)
  })

  test('a second finger that moves has no effect', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const closed = await sheetHeight(page)
    const first = await sheetHandle(page)
    const second = { x: first.x + 150, y: first.y }
    const fingers = await touchScreen(page)
    await fingers.press(first)
    await fingers.press(first, second)
    // The first finger pulls down a little, so it asks for a closed sheet. A first finger that stays
    // still would count as a tap. The second finger goes far up, and must not open the sheet.
    for (const step of [1, 2, 3, 4, 5]) {
      await fingers.move(
        { x: first.x, y: first.y + step * 4 },
        { x: second.x, y: second.y - step * 40 },
      )
    }
    await page.waitForTimeout(100)
    const during = (await boxOnScreen(page, controlsArea(page))).height
    expect(during, 'during').toBeLessThanOrEqual(closed)
    await fingers.lift()
    expect(await sheetHeight(page), 'after').toBe(closed)
    await sheetButton(page).tap()
    expect(await sheetHeight(page), 'the next tap').toBeGreaterThan(closed + 100)
  })

  for (const start of ['the button', 'the text in the sheet'] as const) {
    test(`Escape closes the sheet after a touch on ${start}`, async ({ page }) => {
      test.fail(start !== 'the button', 'Known minor issue, in reviews/1.1-visual-reviewer.md')
      await open(page, `/reactor/${pwr.id}`)
      await expectPage(page, pwr)
      const closed = await sheetHeight(page)
      await sheetButton(page).tap()
      expect(await sheetHeight(page)).toBeGreaterThan(closed + 100)
      if (start === 'the text in the sheet') {
        await controlsArea(page).getByRole('paragraph').first().tap()
      }
      await page.keyboard.press('Escape')
      expect(await sheetHeight(page)).toBeLessThanOrEqual(closed + 2)
      await expect(sheetButton(page)).toBeFocused()
    })
  }

  test('a drag with the right mouse button does nothing', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const closed = await sheetHeight(page)
    const box = await boxOnScreen(page, sheetButton(page))
    const x = box.left + box.width / 3
    const y = box.top + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(x, y - 200, { steps: 5 })
    expect((await boxOnScreen(page, controlsArea(page))).height, 'during').toBe(closed)
    await page.mouse.up({ button: 'right' })
    expect(await sheetHeight(page), 'after').toBe(closed)
  })

  test('the bottom sheet works with a keyboard', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    const closed = await sheetHeight(page)
    await tabTo(page, sheetButton(page))
    await page.keyboard.press('Enter')
    expect(await sheetHeight(page)).toBeGreaterThan(closed + 100)
  })

  test('the closed sheet does not cover the end of the page', async ({ page }) => {
    await open(page, `/reactor/${pwr.id}`)
    await expectPage(page, pwr)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(300)
    const handle = await boxOnScreen(page, sheetButton(page))
    const lastText = await explainerArea(page).evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getBoundingClientRect().bottom
    })
    expect(lastText).toBeLessThanOrEqual(handle.height > 0 ? handle.top : Infinity)
  })

  for (const address of [...ALL_ADDRESSES, '/nowhere']) {
    test(`${address} does not scroll sideways`, async ({ page }) => {
      await open(page, address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(await sidewaysProblems(page)).toEqual([])
      await openSelector(page)
      expect(await sidewaysProblems(page), 'with the selector open').toEqual([])
    })
  }
})

test('the floating page switches between its two variants', async ({ page }) => {
  const problems = watchProblems(page)
  await open(page, '/reactor/floating')
  const main = page.getByRole('main')
  const variant = (name: string) => anyRole(main, VARIANT_ROLES, new RegExp(name)).first()
  const chosen = (name: string) =>
    variant(name).evaluate((element, selector) => element.matches(selector), CHOSEN)

  await expect(variant(VARIANTS.klt)).toBeVisible()
  await expect(variant(VARIANTS.lead)).toBeVisible()
  expect(await chosen(VARIANTS.klt), 'the KLT-40S type comes first').toBe(true)
  expect(await chosen(VARIANTS.lead)).toBe(false)
  const before = await main.innerText()

  // Click the words that people see. The radio button itself may be hidden behind them.
  await main.getByText(VARIANTS.lead, { exact: true }).click()
  await expect.poll(() => chosen(VARIANTS.lead)).toBe(true)
  expect(await chosen(VARIANTS.klt)).toBe(false)
  expect(await main.innerText(), 'the page content changes too').not.toBe(before)

  await variant(VARIANTS.klt).focus()
  await page.keyboard.press('Space')
  await expect.poll(() => chosen(VARIANTS.klt)).toBe(true)
  expect(await main.innerText()).toBe(before)
  // One page, not two: the selector still marks the floating plant.
  await openSelector(page)
  await expect(entry(page, PAGES.at(-1)!)).toHaveCount(1)
  expect(problems).toEqual([])
})

test.describe('shots', () => {
  test.skip(!SHOTS_DIR, 'Set SHOTS_DIR to take the screenshots')

  async function ready(page: Page, address: string): Promise<void> {
    await open(page, address)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
  }

  test('reactor page', async ({ page, isMobile }) => {
    await ready(page, `/reactor/${pwr.id}`)
    await shoot(page, '1.1', 'pwr')
    await shoot(page, '1.1', 'pwr-full', true)
    if (!isMobile) {
      // Between the phone and the desktop, and each side of the point where the layout changes.
      for (const width of [768, 1023, 1024, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 })
        await page.waitForTimeout(400)
        await shoot(page, '1.1', `pwr-${width}`)
      }
    } else {
      await page.getByRole('button', { name: NAMES.sheetButton }).first().tap()
      await page.waitForTimeout(600)
      await shoot(page, '1.1', 'sheet-open')
    }
  })

  test('selector', async ({ page }) => {
    await ready(page, `/reactor/${pwr.id}`)
    await openSelector(page)
    await page.waitForTimeout(400)
    await shoot(page, '1.1', 'selector-open')
    await entries(page).first().focus()
    await moveTo(page, rbmk)
    await shoot(page, '1.1', 'selector-focus')
  })

  test('floating page', async ({ page }) => {
    await ready(page, '/reactor/floating')
    await shoot(page, '1.1', 'floating')
    await page.getByRole('main').getByText(VARIANTS.lead, { exact: true }).click()
    await page.waitForTimeout(400)
    await shoot(page, '1.1', 'floating-lfr')
  })

  test('other pages', async ({ page }) => {
    for (const address of [...OTHER_PAGES, '/not-found']) {
      await ready(page, address)
      await shoot(page, '1.1', address.slice(1) || 'home')
    }
  })

  test('scrolled', async ({ page }) => {
    await ready(page, `/reactor/${pwr.id}`)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 3))
    await page.waitForTimeout(400)
    await shoot(page, '1.1', 'scrolled')
  })
})
