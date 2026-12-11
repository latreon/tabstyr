import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 1,
  // A committed test.only would silently skip the rest of the suite in CI.
  forbidOnly: !!process.env.CI,
  // CI never writes a missing baseline and passes: it fails, so a platform without
  // baselines (the Linux runner) is visible instead of unchecked.
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  use: { trace: 'on-first-retry' },
  // Small font-rendering noise passes; a real layout or color change does not.
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
});
