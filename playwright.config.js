// Browser tests (e2e/*.spec.js): `npm run e2e`. Each spec file starts its own
// Raneto in the test process (e2e/site.js), so no server needs starting first
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  // A test.only left in by mistake fails the run instead of skipping the rest
  forbidOnly: true,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
