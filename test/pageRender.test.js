// How a page's Markdown becomes HTML, over HTTP. A file of its own, so no
// other test has rendered a page in this module registry first.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import session from 'express-session';
import { marked } from 'marked';
import request from 'supertest';
import initialize from '../app/index.js';
import { createConfig, recordingLogger, THEME } from './configHelpers.js';
import { closeServers, serve } from './serve.js';

const REQUEST_TIMEOUT_MS = 2000;

let contentDir;
let app;

beforeAll(async () => {
  contentDir = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-render-test-')),
  );
  await fs.writeFile(
    path.join(contentDir, 'intro.md'),
    '# Intro\n\nText.\n\n## Intro\n',
  );
  app = initialize(
    createConfig({
      session_secret: crypto.randomBytes(32).toString('base64'),
      site_title: 'Test Docs',
      ...THEME,
      content_dir: contentDir + path.sep,
    }),
    {
      logger: recordingLogger(),
      env: {},
      requestLogging: false,
      sessionStore: new session.MemoryStore(),
    },
  );
});

afterEach(closeServers);

afterAll(async () => {
  await fs.rm(contentDir, { recursive: true, force: true });
});

async function view(url) {
  const response = await request(await serve(app))
    .get(url)
    .timeout(REQUEST_TIMEOUT_MS);
  expect(response.status).toBe(200);
  return response.text;
}

describe('page rendering', () => {
  it('gives repeated headings their own ids, the same on every view', async () => {
    for (let i = 0; i < 3; i++) {
      const html = await view('/intro');
      expect(html).toContain('<h1 id="intro">Intro</h1>');
      expect(html).toContain('<h2 id="intro-1">Intro</h2>');
    }
  });

  // Adding the heading-id extension to the shared instance on each view
  // stacked one more copy every time, until rendering overflowed the stack
  it('leaves the shared marked instance as it was', async () => {
    const before = marked.parse('# Intro\n');

    await view('/intro');
    await view('/intro');

    expect(before).toBe('<h1>Intro</h1>\n');
    expect(marked.parse('# Intro\n')).toBe(before);
  });
});
