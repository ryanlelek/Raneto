// Starts Raneto for one spec file: a throwaway content folder, sessions in
// memory, and the theme set in config/config.js, listening on 127.0.0.1 on a
// free port
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import session from 'express-session';
import initialize from '../app/index.js';
import { createConfig, recordingLogger, THEME } from '../test/configHelpers.js';

export async function startSite(files, overrides = {}) {
  // The real path, so pages are found even when the temp folder is a symlink
  const contentDir = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-e2e-')),
  );
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(contentDir, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
  }

  const config = createConfig({
    // A new random secret each run, like `openssl rand -base64 32`
    session_secret: crypto.randomBytes(32).toString('base64'),
    site_title: 'Test Docs',
    // As config/config.js sets it; the theme loads its messages by it
    locale: 'en',
    ...THEME,
    content_dir: contentDir + path.sep,
    // The browser reaches the site over plain HTTP on 127.0.0.1
    insecure_allow_http: true,
    ...overrides,
  });
  const app = initialize(config, {
    logger: recordingLogger(),
    env: {},
    requestLogging: false,
    sessionStore: new session.MemoryStore(),
  });

  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    contentDir,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(contentDir, { recursive: true, force: true });
    },
  };
}
