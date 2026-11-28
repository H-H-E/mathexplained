import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 8_000 },
  forbidOnly: !!process.env.CI,
  globalSetup: './tests/browser/global-setup.ts',
  outputDir: 'test-results/browser-artifacts',
  reporter: [['list'], ['json', { outputFile: 'test-results/browser-results.json' }], ['html', { outputFolder: 'test-results/browser-report', open: 'never' }]],
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : undefined,
  },
  webServer: !process.env.BASE_URL && !process.env.PLAYWRIGHT_BASE_URL && (process.env.CI || process.env.PLAYWRIGHT_START_SERVER === '1') ? {
    command: 'npm run start -- --port 3000',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  } : undefined,
});
