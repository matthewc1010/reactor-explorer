import { defineConfig } from '@playwright/test'

// Set E2E_PORT to run more than one worktree at the same time. Set E2E_URL to test a site that is
// already running, such as the live one.
const port = Number(process.env.E2E_PORT ?? 4173)

// Checks run against the production build. Frame rates here mean nothing: WebGL is drawn in software.
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_URL ?? `http://localhost:${port}/reactor-explorer/`,
    browserName: 'chromium',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: process.env.E2E_URL
    ? undefined
    : {
        command: `npm run build && npm run preview -- --port ${port} --strictPort`,
        port,
        reuseExistingServer: false,
      },
})
