import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.QA_EXTERNAL_BASE_URL ?? 'http://127.0.0.1:4174';

export default defineConfig({
  testDir: './e2e',
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: { baseURL },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'mobile-chrome', use: devices['Pixel 7'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'mobile-webkit', use: devices['iPhone 13'] },
  ],
  webServer: process.env.QA_EXTERNAL_BASE_URL ? undefined : {
    command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
    url: baseURL,
  },
});
