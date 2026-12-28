import {
  afterLoginUrl,
  loginUrl,
  safeNextPath,
} from '../app/functions/loginRedirect.js';

describe('safeNextPath()', () => {
  it.each([
    '/',
    '/guide',
    '/guide/start/edit',
    '/v1.2?tab=2#install',
    '/caf%C3%A9',
    '/login-help',
  ])('keeps the path %j', (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    undefined,
    null,
    ['/guide'],
    '',
    'guide',
    'javascript:alert(1)',
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/guide\nLocation: x',
    '/guide page',
    `/${'a'.repeat(2048)}`,
    '/login',
    '/LOGIN/',
    '/logout',
    '/rn-login',
  ])('refuses %j', (path) => {
    expect(safeNextPath(path)).toBeUndefined();
  });
});

describe('loginUrl()', () => {
  const config = { base_url: '/kb' };

  it('adds the page a GET or HEAD asked for', () => {
    expect(loginUrl(config, { method: 'GET', url: '/a%20b/edit?x=1' })).toBe(
      '/kb/login?next=%2Fa%2520b%2Fedit%3Fx%3D1',
    );
    expect(loginUrl(config, { method: 'HEAD', url: '/guide' })).toBe(
      '/kb/login?next=%2Fguide',
    );
  });

  it('adds no page for the home page, another method or an unsafe path', () => {
    expect(loginUrl(config, { method: 'GET', url: '/' })).toBe('/kb/login');
    expect(loginUrl(config, { method: 'POST', url: '/rn-edit' })).toBe(
      '/kb/login',
    );
    expect(loginUrl(config, { method: 'GET', url: '//evil.example' })).toBe(
      '/kb/login',
    );
  });
});

describe('afterLoginUrl()', () => {
  it('goes to the page, or the home page when it is unsafe or missing', () => {
    const config = { base_url: 'https://docs.example.com/kb' };
    expect(afterLoginUrl(config, '/guide')).toBe(
      'https://docs.example.com/kb/guide',
    );
    expect(afterLoginUrl(config, '//evil.example')).toBe(
      'https://docs.example.com/kb/',
    );
    expect(afterLoginUrl(config, undefined)).toBe(
      'https://docs.example.com/kb/',
    );
  });
});
