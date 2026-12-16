import { expect, test } from '@playwright/test'

test('the page loads without errors', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))

  await page.goto('./')
  await expect(page.getByText('Reactor Explorer').first()).toBeVisible()
  expect(problems).toEqual([])
})
