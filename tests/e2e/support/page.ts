import { join } from 'node:path'
import { type Locator, type Page, test } from '@playwright/test'

/** Collects everything that went wrong on a page. Call it before the first `goto`. */
export function watchProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`exception: ${error.message}`))
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`)
  })
  return problems
}

/** Opens an address inside the app, such as `/reactor/pwr`. The site uses hash addresses. */
export async function open(page: Page, address: string): Promise<void> {
  await page.goto(`./#${address}`)
}

/**
 * Text that sticks out past the right edge of the screen, outside any strip that scrolls sideways.
 * It also finds text that `overflow: hidden` cuts off. The width comes from the test settings,
 * because a phone browser makes its window wider when the content is too wide.
 */
export async function sidewaysProblems(page: Page): Promise<string[]> {
  const width = page.viewportSize()!.width
  return page.evaluate((screenWidth) => {
    const found: string[] = []
    const pageWidth = document.documentElement.scrollWidth
    if (pageWidth > screenWidth) found.push(`the page is ${pageWidth}px wide`)
    for (const element of document.body.querySelectorAll('*')) {
      const ownText = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      )
      if (!ownText || !element.checkVisibility({ visibilityProperty: true })) continue
      const box = element.getBoundingClientRect()
      if (box.width <= 1 || (box.right <= screenWidth + 1 && box.left >= -1)) continue
      let parent = element.parentElement
      while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowX)) {
        parent = parent.parentElement
      }
      if (!parent || parent === document.body || parent === document.documentElement) {
        found.push(
          `"${element.textContent?.trim().slice(0, 40)}" ends at ${Math.round(box.right)}px`,
        )
      }
    }
    return found
  }, width)
}

/** The part of an element that is inside the screen. Zero height when it is hidden. */
export async function boxOnScreen(page: Page, target: Locator) {
  const screen = page.viewportSize()!
  const box = (await target.isVisible()) ? await target.boundingBox() : null
  if (!box) return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }
  const left = Math.max(0, box.x)
  const top = Math.max(0, box.y)
  const right = Math.min(screen.width, box.x + box.width)
  const bottom = Math.min(screen.height, box.y + box.height)
  return {
    left,
    right,
    top,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  }
}

/** Where screenshots go. Without it, the shot tests are skipped. */
export const SHOTS_DIR = process.env.SHOTS_DIR

/** Saves `<step>-<name>-<desktop or phone>.png`. A person, or the reviewer, must then look at it. */
export async function shoot(page: Page, step: string, name: string, fullPage = false) {
  const path = join(SHOTS_DIR!, `${step}-${name}-${test.info().project.name}.png`)
  await page.screenshot({ path, fullPage })
}

interface Point {
  readonly x: number
  readonly y: number
}

/** Real touch events. Each call says where every finger is. */
export async function touchScreen(page: Page) {
  const session = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', fingers: Point[]) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: fingers.map((finger, id) => ({ ...finger, id })),
    })
  return {
    press: (...fingers: Point[]) => send('touchStart', fingers),
    move: (...fingers: Point[]) => send('touchMove', fingers),
    lift: () => send('touchEnd', []),
    cancel: () => send('touchCancel', []),
  }
}

/** One finger pressed at `from`, moved to `to` and lifted. */
export async function touchDrag(page: Page, from: Point, to: Point): Promise<void> {
  const screen = await touchScreen(page)
  await screen.press(from)
  const steps = 8
  for (let step = 1; step <= steps; step++) {
    await screen.move({
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
    })
  }
  await screen.lift()
}
