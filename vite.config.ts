import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // GitHub Pages serves the site from a folder with the name of the repo.
  base: '/reactor-explorer/',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'tests/verify/**/*.test.ts'],
    // Several worktrees often run checks at once. The slowest physics tests take 2 to 4 s alone and
    // went past the 5 s default under that load. Tests should still aim to finish within 5 s.
    testTimeout: 15_000,
  },
})
