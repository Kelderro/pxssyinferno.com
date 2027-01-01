import { defineConfig, devices } from '@playwright/test'

// Smoke tests for a real deployment, including the /api/* functions. CI runs them
// on the Cloudflare Pages deployment of each commit. To run them locally, first
// start `npx wrangler pages dev dist` (the default URL below): unlike
// `astro preview`, it also runs the functions.
export default defineConfig({
  testDir: './smoke',
  outputDir: './test-results/smoke',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8788',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
