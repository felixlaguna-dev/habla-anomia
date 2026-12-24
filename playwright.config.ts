import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://localhost:3020';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }]],
  use: {
    // MUST end with trailing slash so page.goto('./') resolves correctly
    // for GitHub Pages sub-path deployments (e.g. /habla-anomia/)
    baseURL: baseURL.endsWith('/') ? baseURL : baseURL + '/',
    bypassCSP: true,
    ignoreHTTPSErrors: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 8_000,
    navigationTimeout: 15_000,
    // Headless Chrome here stalls for seconds when the page builds its
    // AudioContext (the first chime); with audio output off it does not.
    launchOptions: { args: ['--disable-audio-output'] },
  },
  projects: [
    {
      name: 'mobile',
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
