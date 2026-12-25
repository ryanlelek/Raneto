// Broad end-to-end tests of the assembled app (app/index.js)
// driven over HTTP with supertest
import crypto from 'node:crypto';
import path from 'node:path';
import request from 'supertest';
import initialize from '../app/index.js';
import { createConfig, recordingLogger } from './configHelpers.js';

const THEME_DIR = path.join(
  import.meta.dirname,
  '..',
  'node_modules',
  '@raneto',
  'theme-default',
);
// A new random secret each run, like `openssl rand -base64 32`, so no fixed
// secret lives in the repo and none is mistaken for a real one
const SESSION_SECRET = crypto.randomBytes(32).toString('base64');
// Fail fast instead of waiting for Jest's timeout if a request hangs
const REQUEST_TIMEOUT_MS = 2000;

function buildApp(overrides = {}, { env = {}, logger } = {}) {
  const config = createConfig({
    session_secret: SESSION_SECRET,
    site_title: 'Test Docs',
    theme_dir: THEME_DIR,
    theme_name: 'dist',
    ...overrides,
  });
  return initialize(config, {
    logger: logger ?? recordingLogger(),
    env,
    requestLogging: false,
  });
}

function get(app, url) {
  return request(app).get(url).timeout(REQUEST_TIMEOUT_MS);
}

describe('app: public site without authentication', () => {
  // Also covers: the config has no home_meta
  it('serves home, pages, search, static files, sitemap, errors and security headers', async () => {
    const app = buildApp({ hostname: 'docs.example.com' });

    const home = await get(app, '/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('Example Page');
    expect(home.text).not.toContain('Hidden Page');

    const csp = home.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(home.headers['x-content-type-options']).toBe('nosniff');
    expect(home.headers['ratelimit-policy']).toBeDefined();

    const page = await get(app, '/example-page');
    expect(page.status).toBe(200);
    expect(page.text).toContain('This is some example content.');

    const nested = await get(app, '/sub/page');
    expect(nested.status).toBe(200);

    const search = await get(app, '/?search=example');
    expect(search.status).toBe(200);
    expect(search.text).toContain('Example Page');

    const favicon = await get(app, '/favicon.ico');
    expect(favicon.status).toBe(200);

    const translations = await get(app, '/translations/en.json');
    expect(translations.status).toBe(200);
    expect(translations.body.api.loginSuccessful).toBe('Login Successful');

    const sitemap = await get(app, '/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers['content-type']).toContain('application/xml');
    expect(sitemap.text).toContain(
      '<loc>https://docs.example.com/example-page</loc>',
    );
    expect(sitemap.text).toContain(
      '<loc>https://docs.example.com/sub/page</loc>',
    );

    const missing = await get(app, '/no-such-page');
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('Looks like this page doesn&#39;t exist.');

    // Auth and editor routes are not mounted, and no session is started
    expect((await get(app, '/login')).status).toBe(404);
    expect((await request(app).post('/rn-login').send({})).status).toBe(404);
    expect((await request(app).post('/rn-edit').send({})).status).toBe(404);
    expect(home.headers['set-cookie']).toBeUndefined();
  });
});

describe('initialize() - trust proxy', () => {
  it('sets trust proxy on app when trust_proxy is configured', () => {
    const app = buildApp({ trust_proxy: 1 });
    expect(app.get('trust proxy')).toBe(1);
  });

  it('leaves trust proxy at Express default when trust_proxy is not configured', () => {
    const app = buildApp();
    expect(app.get('trust proxy')).toBe(false);
  });
});
