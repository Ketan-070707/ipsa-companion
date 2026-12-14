import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 45000,
  use: {
    baseURL: process.env.TEST_URL || 'http://127.0.0.1:4174',
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1440, height: 900 },
  },
  outputDir: 'test-results/' + (process.env.TEST_SET || 'all'),
})
