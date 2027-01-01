// Browser tests (e2e/*.spec.js): `npm run e2e`. Each spec file starts its own
// Raneto in the test process (e2e/site.js), so no server needs starting first
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// macOS 27 stops Firefox reading ~/Library/Application Support/Firefox, which
// it does even with the temporary profile Playwright gives it, and it exits
// with "Could not find profile folder". CFFIXED_USER_HOME points macOS's
// folder lookups at a home of its own in the temp folder instead
function firefoxEnv() {
  if (process.platform !== 'darwin') {
    return process.env;
  }
  const home = path.join(os.tmpdir(), 'raneto-e2e-firefox-home');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  return { ...process.env, CFFIXED_USER_HOME: home };
}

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
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        launchOptions: { env: firefoxEnv() },
      },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
