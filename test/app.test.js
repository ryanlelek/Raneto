// Broad end-to-end tests of the assembled app (app/index.js)
// driven over HTTP with supertest
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import session from 'express-session';
import request from 'supertest';
import initialize from '../app/index.js';
import { createConfig, recordingLogger, THEME } from './configHelpers.js';
import { closeServers, serve } from './serve.js';

// A new random secret each run, like `openssl rand -base64 32`, so no fixed
// secret lives in the repo and none is mistaken for a real one
const SESSION_SECRET = crypto.randomBytes(32).toString('base64');
const USERNAME = 'editor';
const PASSWORD = crypto.randomBytes(24).toString('base64');
const credentials = [{ username: USERNAME, password: PASSWORD }];
// Fail fast instead of waiting for Jest's timeout if a request hangs
const REQUEST_TIMEOUT_MS = 2000;

function buildApp(overrides = {}, { env = {}, logger } = {}) {
  const config = createConfig({
    session_secret: SESSION_SECRET,
    site_title: 'Test Docs',
    ...THEME,
    ...overrides,
  });
  return initialize(config, {
    logger: logger ?? recordingLogger(),
    env,
    requestLogging: false,
    // Keeps logins in memory, so tests write no ./sessions folder
    sessionStore: new session.MemoryStore(),
  });
}

async function get(app, url) {
  return request(await serve(app))
    .get(url)
    .timeout(REQUEST_TIMEOUT_MS);
}

afterEach(closeServers);

async function login(agent) {
  const response = await agent
    .post('/rn-login')
    .send({ username: USERNAME, password: PASSWORD })
    .timeout(REQUEST_TIMEOUT_MS);
  expect(response.body.status).toBe(1);
  return response;
}

function sessionCookie(response) {
  return (response.headers['set-cookie'] ?? []).find((cookie) =>
    cookie.startsWith('raneto.sid='),
  );
}

// One Content-Security-Policy directive, such as "script-src 'self' ..."
function cspDirective(response, name) {
  return response.headers['content-security-policy']
    .split(';')
    .map((directive) => directive.trim())
    .find((directive) => directive.startsWith(`${name} `));
}

function cspNonce(response) {
  return response.headers['content-security-policy'].match(
    /'nonce-([^']+)'/,
  )?.[1];
}

// The nonce the page hands to its scripts, with Mustache's escaping undone
function pageNonce(response) {
  return response.text
    .match(/data-csp-nonce="([^"]*)"/)?.[1]
    .replaceAll('&#x2F;', '/')
    .replaceAll('&#x3D;', '=');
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
    expect(
      (
        await request(await serve(app))
          .post('/rn-login')
          .send({})
      ).status,
    ).toBe(404);
    expect(
      (
        await request(await serve(app))
          .post('/rn-edit')
          .send({})
      ).status,
    ).toBe(404);
    expect(home.headers['set-cookie']).toBeUndefined();
  });

  it('adds CSP nonces unless csp_nonce is false, and Google Analytics sources only when configured', async () => {
    const plain = await get(buildApp(), '/');
    expect(plain.headers['content-security-policy']).not.toContain(
      'googletagmanager',
    );
    // Unset means on: the header lists the nonce the page carries
    expect(cspNonce(plain)).toBeTruthy();
    expect(pageNonce(plain)).toBe(cspNonce(plain));

    const off = await get(buildApp({ csp_nonce: false }), '/');
    expect(cspNonce(off)).toBeUndefined();
    expect(pageNonce(off)).toBe('');

    const app = buildApp({ csp_nonce: true, google_analytics_id: 'G-TEST123' });
    const first = await get(app, '/');
    const second = await get(app, '/');

    // The sources Google's CSP guide lists for GA4, regional hosts included
    const sources = (name) => cspDirective(first, name).split(' ');
    expect(sources('script-src')).toContain('https://*.googletagmanager.com');
    expect(sources('connect-src')).toEqual(
      expect.arrayContaining([
        'https://*.google-analytics.com',
        'https://*.analytics.google.com',
        'https://*.googletagmanager.com',
      ]),
    );

    // Scripts and styles share one nonce per response, the page hands that
    // same nonce to its scripts, and the next response gets a new one
    const nonce = cspNonce(first);
    expect(nonce).toBeTruthy();
    expect(cspDirective(first, 'script-src')).toContain(`'nonce-${nonce}'`);
    expect(cspDirective(first, 'style-src')).toContain(`'nonce-${nonce}'`);
    expect(pageNonce(first)).toBe(nonce);
    expect(cspNonce(second)).not.toBe(nonce);
  });

  it('tells browsers to use HTTPS unless insecure_allow_http is set', async () => {
    const secure = await get(buildApp(), '/');
    expect(secure.headers['content-security-policy']).toContain(
      'upgrade-insecure-requests',
    );
    expect(secure.headers['strict-transport-security']).toContain('max-age=');

    // The environment variable turns it on too, with a startup warning
    const logger = recordingLogger();
    const http = await get(
      buildApp({}, { env: { INSECURE_ALLOW_HTTP: 'true' }, logger }),
      '/',
    );
    expect(http.status).toBe(200);
    const csp = http.headers['content-security-policy'];
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(http.headers['strict-transport-security']).toBeUndefined();
    // The other protections stay
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(http.headers['x-content-type-options']).toBe('nosniff');
    expect(logger.warnings.join('\n')).toContain('insecure_allow_http');
  });

  it('mounts under base_url unless nowrap is set', async () => {
    const wrapped = buildApp({ base_url: '/kb' }, { env: { PORT: '3000' } });
    expect((await get(wrapped, '/kb/example-page')).status).toBe(200);
    expect((await get(wrapped, '/example-page')).status).toBe(404);
    // server.js listens on the returned app's port
    expect(wrapped.get('port')).toBe('3000');

    const nowrap = buildApp({ base_url: '/kb', nowrap: true });
    expect((await get(nowrap, '/example-page')).status).toBe(200);
  });

  it('listens on ADDRESS, then the deprecated HOST, then 127.0.0.1', () => {
    expect(buildApp().get('host')).toBe('127.0.0.1');
    expect(buildApp({}, { env: { ADDRESS: '::1' } }).get('host')).toBe('::1');

    const logger = recordingLogger();
    const host = buildApp(
      {},
      { env: { HOST: '0.0.0.0', PORT: '3000' }, logger },
    );
    expect(host.get('host')).toBe('0.0.0.0');
    expect(host.get('port')).toBe('3000');
    expect(logger.warnings).toContain(
      'HOST is deprecated; use ADDRESS instead',
    );

    const both = buildApp({}, { env: { ADDRESS: '::1', HOST: '0.0.0.0' } });
    expect(both.get('host')).toBe('::1');
  });
});

describe('app: rate limit', () => {
  // As app/index.js sets it
  const RATE_LIMIT = 200;

  it('counts pages, not the theme and translation files they load', async () => {
    const server = await serve(buildApp());
    for (let i = 0; i <= RATE_LIMIT; i++) {
      for (const file of ['/scripts/raneto.js', '/translations/en.json']) {
        const response = await request(server)
          .get(file)
          .timeout(REQUEST_TIMEOUT_MS);
        expect(response.status).toBe(200);
        expect(response.headers['ratelimit-remaining']).toBeUndefined();
      }
    }

    const page = await request(server)
      .get('/example-page')
      .timeout(REQUEST_TIMEOUT_MS);
    expect(page.status).toBe(200);
    expect(page.headers['ratelimit-remaining']).toBe(String(RATE_LIMIT - 1));
  });

  it('refuses pages over the limit', async () => {
    const server = await serve(buildApp());
    for (let i = 0; i < RATE_LIMIT; i++) {
      await request(server).get('/missing').timeout(REQUEST_TIMEOUT_MS);
    }
    const over = await request(server)
      .get('/example-page')
      .timeout(REQUEST_TIMEOUT_MS);
    expect(over.status).toBe(429);
  });
});

describe('app: login', () => {
  it('with authentication_for_edit, anyone can read and editing needs a login', async () => {
    const app = buildApp({
      authentication: true,
      authentication_for_edit: true,
      allow_editing: true,
      credentials,
    });

    expect((await get(app, '/example-page')).status).toBe(200);
    expect((await get(app, '/login')).status).toBe(200);

    const editPage = await get(app, '/example-page/edit');
    expect(editPage.status).toBe(302);
    expect(editPage.headers.location).toBe(
      '/login?next=%2Fexample-page%2Fedit',
    );

    const save = await request(await serve(app))
      .post('/rn-edit')
      .send({})
      .timeout(REQUEST_TIMEOUT_MS);
    // Not a redirect: the editor would get the login page's HTML
    expect(save.status).toBe(401);
    expect(save.body).toEqual({ status: 1, message: 'Login required' });

    const agent = request.agent(await serve(app));
    const wrong = await agent
      .post('/rn-login')
      .send({ username: USERNAME, password: 'wrong' })
      .timeout(REQUEST_TIMEOUT_MS);
    expect(wrong.body.status).toBe(0);
    expect(sessionCookie(wrong)).toBeUndefined();

    const cookie = sessionCookie(await login(agent));
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure');

    expect((await agent.get('/example-page/edit')).status).toBe(200);

    const logout = await agent.get('/logout');
    expect(logout.status).toBe(302);
    expect(logout.headers.location).toBe('/');
    expect((await agent.get('/example-page/edit')).status).toBe(302);
  });

  it.each(['/rn-edit', '/rn-delete', '/rn-add-page', '/rn-add-category'])(
    'logged out, %s answers 401 and changes nothing',
    async (route) => {
      const dir = await fs.realpath(
        await fs.mkdtemp(path.join(os.tmpdir(), 'raneto-logged-out-')),
      );
      try {
        await fs.writeFile(path.join(dir, 'page.md'), 'Kept.\n');
        const app = buildApp({
          authentication: true,
          authentication_for_edit: true,
          allow_editing: true,
          credentials,
          content_dir: dir + path.sep,
        });
        const response = await request(await serve(app))
          .post(route)
          .type('form')
          .send({
            file: 'page',
            content: 'Changed.',
            name: 'new',
            category: 'new',
          })
          .timeout(REQUEST_TIMEOUT_MS);
        expect(response.status).toBe(401);
        expect(response.headers.location).toBeUndefined();
        expect(response.body).toEqual({ status: 1, message: 'Login required' });
        expect(await fs.readdir(dir)).toEqual(['page.md']);
        expect(await fs.readFile(path.join(dir, 'page.md'), 'utf8')).toBe(
          'Kept.\n',
        );
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    },
  );

  it('never sends the session cookie over plain HTTP in production', async () => {
    const app = buildApp(
      { authentication: true, authentication_for_edit: true, credentials },
      { env: { NODE_ENV: 'production' } },
    );
    // The cookie is Secure in production, so express-session withholds it
    // on an HTTP connection
    const response = await login(request(await serve(app)));
    expect(sessionCookie(response)).toBeUndefined();
  });

  it('with authentication_for_edit false, reading needs a login too', async () => {
    const app = buildApp({
      authentication: true,
      authentication_for_edit: false,
      credentials,
    });

    const redirects = {
      '/': '/login',
      '/example-page': '/login?next=%2Fexample-page',
      '/missing-page': '/login?next=%2Fmissing-page',
      '/sitemap.xml': '/login?next=%2Fsitemap.xml',
    };
    for (const [url, location] of Object.entries(redirects)) {
      const response = await get(app, url);
      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(location);
    }
    const loginPage = await get(app, '/login');
    expect(loginPage.status).toBe(200);
    expect(loginPage.text).not.toContain('href="/example-page"');

    const agent = request.agent(await serve(app));
    await login(agent);
    expect((await agent.get('/example-page')).status).toBe(200);

    // Once logged in, error pages show the menu
    const missing = await agent.get('/missing-page');
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('href="/example-page"');
  });

  it('after logging in, goes back to the page that asked for the login', async () => {
    const app = buildApp({
      base_url: '/kb',
      authentication: true,
      authentication_for_edit: true,
      allow_editing: true,
      credentials,
    });
    const editPage = await get(app, '/kb/example-page/edit');
    expect(editPage.headers.location).toBe(
      '/kb/login?next=%2Fexample-page%2Fedit',
    );

    // The login form sends the page back with the credentials
    const loginPage = await get(app, editPage.headers.location);
    expect(loginPage.text).toContain(
      'name="next" value="&#x2F;example-page&#x2F;edit"',
    );
    const elsewhere = await get(app, '/kb/login?next=%2F%2Fevil.example');
    expect(elsewhere.status).toBe(200);
    expect(elsewhere.text).not.toContain('name="next"');

    const agent = request.agent(await serve(app));
    const wrong = await agent
      .post('/kb/rn-login')
      .send({ username: USERNAME, password: 'wrong', next: '/example-page' })
      .timeout(REQUEST_TIMEOUT_MS);
    expect(wrong.body).not.toHaveProperty('redirect');

    for (const next of [undefined, '//evil.example', 'https://evil.example']) {
      const response = await agent
        .post('/kb/rn-login')
        .send({ username: USERNAME, password: PASSWORD, next })
        .timeout(REQUEST_TIMEOUT_MS);
      expect(response.body.redirect).toBe('/kb/');
    }
    const back = await agent
      .post('/kb/rn-login')
      .send({
        username: USERNAME,
        password: PASSWORD,
        next: '/example-page/edit',
      })
      .timeout(REQUEST_TIMEOUT_MS);
    expect(back.body).toMatchObject({
      status: 1,
      redirect: '/kb/example-page/edit',
    });
    expect((await agent.get(back.body.redirect)).status).toBe(200);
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
