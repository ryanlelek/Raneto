// After logging in, the browser goes back to the page that sent it to the
// login page. That page travels as ?next=, a path inside the site such as
// /guide/start/edit, and is used only if it can't lead to another site.

const MAX_NEXT_LENGTH = 2048;
// Checks that the path stays on this origin
const SAME_ORIGIN = 'http://raneto.invalid';
// Going back to these would show the login page again or log out
const NOT_NEXT = new Set(['/login', '/logout', '/rn-login']);

// The path, or undefined when it isn't a path inside this site
function safeNextPath(value) {
  if (typeof value !== 'string' || value.length > MAX_NEXT_LENGTH) {
    return undefined;
  }
  // Browsers read "//host", "/\host" and "/<tab>/host" as another site
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return undefined;
  }
  for (const char of value) {
    const code = char.codePointAt(0);
    if (code <= 0x20 || code === 0x7f) {
      return undefined;
    }
  }
  const url = new URL(value, SAME_ORIGIN);
  const page = url.pathname.toLowerCase().replace(/\/+$/, '');
  if (url.origin !== SAME_ORIGIN || NOT_NEXT.has(page)) {
    return undefined;
  }
  return value;
}

// The login page's address, with ?next= for the page the browser asked for
function loginUrl(config, req) {
  const login = `${config.base_url}/login`;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return login;
  }
  const next = safeNextPath(req.url);
  if (next === undefined || next === '/') {
    return login;
  }
  return `${login}?next=${encodeURIComponent(next)}`;
}

// A logged-out page request goes to the login page. Anything else, such as
// the editor's save, gets a 401: a redirect would answer it with the login
// page's HTML, which it can't tell from a failed save
function refuseLoggedOut(config, req, res) {
  if (req.method === 'GET' || req.method === 'HEAD') {
    res.redirect(302, loginUrl(config, req));
    return;
  }
  res.status(401).json({
    status: 1,
    message: config.lang.api.loginRequired || 'Login required',
  });
}

// Where /rn-login sends the browser after a login
function afterLoginUrl(config, next) {
  return `${config.base_url}${safeNextPath(next) ?? '/'}`;
}

export { afterLoginUrl, loginUrl, refuseLoggedOut, safeNextPath };
