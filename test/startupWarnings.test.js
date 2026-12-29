// Warnings Node prints when the app starts. The app starts in a separate
// node process: Jest gives each test file its own `process`, which never
// sees Node's warnings, and Node prints each deprecation only once.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const START_APP = `
import crypto from 'node:crypto';
import session from 'express-session';
import initialize from './app/index.js';
import { createConfig, recordingLogger, THEME } from './test/configHelpers.js';

initialize(
  createConfig({
    session_secret: crypto.randomBytes(32).toString('base64'),
    ...THEME,
  }),
  {
    logger: recordingLogger(),
    env: {},
    requestLogging: false,
    sessionStore: new session.MemoryStore(),
  },
);
`;

describe('starting the app', () => {
  it('prints no warnings', async () => {
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      ['--input-type=module', '--eval', START_APP],
      {
        cwd: ROOT,
        // Only what node needs to run: no NODE_OPTIONS from the test run
        env: { PATH: process.env.PATH, NODE_ENV: 'test' },
        timeout: 10_000,
      },
    );

    expect(stderr).toBe('');
    expect(stdout).toBe('');
  });
});
