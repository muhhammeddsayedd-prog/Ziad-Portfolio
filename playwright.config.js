import { defineConfig, devices } from '@playwright/test';

// BASE_URL=https://… npx playwright test   → runs the suite against a deployed site
const BASE_URL = process.env.BASE_URL || 'http://localhost:4173';
const LOCAL = !process.env.BASE_URL;

// Headless Chromium has no GPU here: use SwiftShader so the WebGL hero renders.
const chromiumGL = { launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } };

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: LOCAL ? 3 : 4,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromiumGL } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
    { name: 'android', use: { ...devices['Pixel 7'], ...chromiumGL } },
  ],
  webServer: LOCAL ? {
    command: 'npm run build && npm run preview',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  } : undefined,
});
