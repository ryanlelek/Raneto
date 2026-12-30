import path from 'node:path';
import validateConfig from '../app/core/configValidation.js';
import languageLoad from '../app/core/language.js';
import { recordingLogger } from './configHelpers.js';

const validBase = {
  session_secret: 'a-valid-session-secret-for-testing-purposes',
  content_dir: path.join(import.meta.dirname, '..', 'content'),
  image_url: '/images',
  base_url: '',
};

describe('#validateConfig()', () => {
  // Session secret

  it('throws when session_secret is missing', () => {
    expect(() => validateConfig({})).toThrow('config.session_secret');
  });

  it('throws when session_secret is empty string', () => {
    expect(() => validateConfig({ ...validBase, session_secret: '' })).toThrow(
      'config.session_secret',
    );
  });

  it('throws when session_secret is too short', () => {
    expect(() =>
      validateConfig({ ...validBase, session_secret: 'short' }),
    ).toThrow('config.session_secret');
  });

  it('warns but accepts deprecated config.secret and copies to session_secret', () => {
    const config = {
      ...validBase,
      session_secret: undefined,
      secret: 'a-valid-session-secret-for-testing-purposes',
    };
    const logger = recordingLogger();
    expect(() => validateConfig(config, logger)).not.toThrow();
    expect(config.session_secret).toBe(config.secret);
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain('config.secret is deprecated');
  });

  it('does not throw for valid config', () => {
    expect(() => validateConfig({ ...validBase })).not.toThrow();
  });

  // Content directory

  it('throws when content_dir is missing', () => {
    expect(() =>
      validateConfig({ ...validBase, content_dir: undefined }),
    ).toThrow('config.content_dir is required');
  });

  it('throws when content_dir does not exist', () => {
    expect(() =>
      validateConfig({ ...validBase, content_dir: '/nonexistent/path' }),
    ).toThrow('does not exist');
  });

  // Image URL

  it('throws when image_url is missing', () => {
    expect(() =>
      validateConfig({ ...validBase, image_url: undefined }),
    ).toThrow('config.image_url');
  });

  // Base URL

  it('throws when base_url is undefined', () => {
    expect(() => validateConfig({ ...validBase, base_url: undefined })).toThrow(
      'config.base_url',
    );
  });

  it('allows empty string base_url', () => {
    expect(() => validateConfig({ ...validBase, base_url: '' })).not.toThrow();
  });

  // Credentials

  it('generates credentials when authentication enabled without credentials', () => {
    const config = { ...validBase, authentication: true };
    const logger = recordingLogger();
    expect(() => validateConfig(config, logger)).not.toThrow();
    expect(Array.isArray(config.credentials)).toBe(true);
    expect(config.credentials.length).toBe(1);
    expect(config.credentials[0].username).toMatch(/^raneto_/);
    expect(logger.logs).toHaveLength(1);
    expect(logger.logs[0]).toContain(config.credentials[0].username);
    expect(logger.logs[0]).toContain(config.credentials[0].password);
  });

  it('generates credentials when credentials array is empty', () => {
    const config = { ...validBase, authentication: true, credentials: [] };
    const logger = recordingLogger();
    expect(() => validateConfig(config, logger)).not.toThrow();
    expect(config.credentials.length).toBe(1);
    expect(logger.logs).toHaveLength(1);
    expect(logger.logs[0]).toContain('generated credentials');
  });

  it('throws when credential is missing username', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        authentication: true,
        credentials: [{ password: 'pass' }],
      }),
    ).toThrow('credentials[0] must have username and password');
  });

  it('throws when credential is missing password', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        authentication: true,
        credentials: [{ username: 'user' }],
      }),
    ).toThrow('credentials[0] must have username and password');
  });

  it('does not throw for valid credentials', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        authentication: true,
        credentials: [{ username: 'admin', password: 'StrongPassword123!' }],
      }),
    ).not.toThrow();
  });

  it('skips credential validation when googleoauth is enabled', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        authentication: true,
        googleoauth: true,
        oauth2: {
          client_id: 'id',
          client_secret: 'secret',
          callback: 'http://localhost/callback',
        },
      }),
    ).not.toThrow();
  });

  // Search languages

  it('accepts a config without searchExtraLanguages', () => {
    expect(() => validateConfig({ ...validBase })).not.toThrow();
  });

  it('throws when searchExtraLanguages is not a list', () => {
    expect(() =>
      validateConfig({ ...validBase, searchExtraLanguages: 'ru' }),
    ).toThrow('config.searchExtraLanguages must be a list');
  });

  // CSP nonce

  it('warns that csp_nonce false blocks the editor styles', () => {
    const logger = recordingLogger();
    validateConfig(
      { ...validBase, csp_nonce: false, allow_editing: true },
      logger,
    );
    expect(logger.warnings).toEqual([
      expect.stringContaining(
        "config.csp_nonce is false — the CSP blocks the editor's styles",
      ),
    ]);
  });

  it.each([
    ['unset with editing', { allow_editing: true }],
    ['true with editing', { csp_nonce: true, allow_editing: true }],
    ['false without editing', { csp_nonce: false, allow_editing: false }],
  ])('does not warn about csp_nonce %s', (_name, settings) => {
    const logger = recordingLogger();
    // With a login, so editing without authentication doesn't warn
    validateConfig(
      {
        ...validBase,
        authentication: true,
        credentials: [{ username: 'admin', password: 'StrongPassword123!' }],
        ...settings,
      },
      logger,
    );
    expect(logger.warnings).toEqual([]);
  });

  // Read protection

  it('warns that authentication_for_read alone does not protect reading', () => {
    const logger = recordingLogger();
    validateConfig({ ...validBase, authentication_for_read: true }, logger);
    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain(
      'config.authentication_for_read is true but config.authentication is not',
    );
  });

  it.each([
    [
      'authentication',
      {
        authentication: true,
        credentials: [{ username: 'admin', password: 'StrongPassword123!' }],
      },
    ],
    [
      'Google OAuth',
      {
        googleoauth: true,
        oauth2: {
          client_id: 'id',
          client_secret: 'secret',
          callback: 'http://localhost/callback',
        },
      },
    ],
  ])('does not warn about authentication_for_read with %s', (_name, auth) => {
    const logger = recordingLogger();
    validateConfig(
      { ...validBase, authentication_for_read: true, ...auth },
      logger,
    );
    expect(logger.warnings).toEqual([]);
  });

  // OAuth2

  it('throws when googleoauth enabled without oauth2 config', () => {
    expect(() => validateConfig({ ...validBase, googleoauth: true })).toThrow(
      'config.oauth2 object is required',
    );
  });

  it('throws when oauth2 is missing client_id', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        googleoauth: true,
        oauth2: { client_secret: 's', callback: 'c' },
      }),
    ).toThrow('config.oauth2.client_id');
  });

  it('throws when oauth2 is missing client_secret', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        googleoauth: true,
        oauth2: { client_id: 'i', callback: 'c' },
      }),
    ).toThrow('config.oauth2.client_secret');
  });

  it('throws when oauth2 is missing callback', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        googleoauth: true,
        oauth2: { client_id: 'i', client_secret: 's' },
      }),
    ).toThrow('config.oauth2.callback');
  });

  // Google group restriction

  it('throws when group restriction enabled without group_name', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        googleoauth: true,
        oauth2: { client_id: 'i', client_secret: 's', callback: 'c' },
        google_group_restriction: { enabled: true, api_key: 'key' },
      }),
    ).toThrow('group_name is required');
  });

  it('throws when group restriction enabled without api_key', () => {
    expect(() =>
      validateConfig({
        ...validBase,
        googleoauth: true,
        oauth2: { client_id: 'i', client_secret: 's', callback: 'c' },
        google_group_restriction: { enabled: true, group_name: 'grp' },
      }),
    ).toThrow('api_key is required');
  });

  // Multiple errors

  it('collects multiple errors into one throw', () => {
    const validateEmpty = () => validateConfig({});
    expect(validateEmpty).toThrow('Config validation failed');
    expect(validateEmpty).toThrow('config.session_secret');
    expect(validateEmpty).toThrow('config.content_dir');
    expect(validateEmpty).toThrow('config.image_url');
    expect(validateEmpty).toThrow('config.base_url');
  });
});

describe('#languageLoad()', () => {
  it('loads English translations', () => {
    const lang = languageLoad('en');
    expect(lang).toHaveProperty('home');
    expect(lang).toHaveProperty('search');
  });

  it('loads Russian translations', () => {
    const lang = languageLoad('ru');
    expect(lang).toHaveProperty('home');
  });

  it('throws for nonexistent locale', () => {
    expect(() => languageLoad('nonexistent')).toThrow();
  });
});
