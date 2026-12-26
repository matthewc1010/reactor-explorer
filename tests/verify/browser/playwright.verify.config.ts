import { defineConfig } from '@playwright/test'

/**
 * The physics-verifier's live page checks (steps 2.5 and 2.6). Run against a production build that is
 * already served, for example:
 *
 *   npm run build && npm run preview -- --port 4397 --strictPort &
 *   npx playwright test -c tests/verify/browser/playwright.verify.config.ts
 *
 * The port is fixed here because this folder is type checked without Node types. Desktop size only:
 * these checks are about the physics shown on the page, not the layout.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../../test-results/verify',
  reporter: 'list',
  workers: 1,
  timeout: 600_000,
  use: {
    baseURL: 'http://localhost:4397/reactor-explorer/',
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
})
