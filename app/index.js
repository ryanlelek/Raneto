// Modules
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import morgan from 'morgan';
import cookie_parser from 'cookie-parser';
import body_parser from 'body-parser';
import moment from 'moment';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mustacheExpress from 'mustache-express';
import session from 'express-session';
import FileStore from 'session-file-store';
import passport from 'passport';
import validateConfig from './core/configValidation.js';
import applyEnvOverrides from './core/envOverrides.js';
import languageLoad from './core/language.js';
import authenticate from './middleware/authenticate.mw.js';
import authReadonly from './middleware/authenticateReadAccess.mw.js';
import errorHandler from './middleware/errorHandler.mw.js';
import oauth2 from './middleware/oauth2.mw.js';
import routeLogin from './routes/login.route.js';
import routeLoginPage from './routes/loginPage.route.js';
import routeLogout from './routes/logout.route.js';
import routePageEdit from './routes/pageEdit.route.js';
import routePageDelete from './routes/pageDelete.route.js';
import routePageCreate from './routes/pageCreate.route.js';
import routeCategoryCreate from './routes/categoryCreate.route.js';
import routeSearch from './routes/search.route.js';
import routeHome from './routes/home.route.js';
import routeWildcard from './routes/wildcard.route.js';
import routeSitemap from './routes/sitemap.route.js';
const __dirname = import.meta.dirname;

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 200;
const SESSION_TTL_SECONDS = 86400; // 24 hours
const SESSION_REAP_INTERVAL_SECONDS = 3600; // 1 hour
const COOKIE_MAX_AGE_MS = 86400000; // 24 hours

// Options are for embedding and tests; defaults match a normal server.
//   logger:         where startup warnings go (console)
//   env:            environment variables to read (process.env)
//   requestLogging: log each request with morgan (true)
//   sessionStore:   express-session store for logins (files under ./sessions)
function initialize(
  config,
  {
    logger = console,
    env = process.env,
    requestLogging = true,
    sessionStore,
  } = {},
) {
  // Apply environment variable overrides (highest priority)
  applyEnvOverrides(config, env);

  // Validate configuration
  validateConfig(config, logger);

  // Load Translations
  if (!config.locale) {
    config.locale = 'en';
  }
  if (!config.lang) {
    config.lang = languageLoad(config.locale);
  }

  // Home page meta (title, description, modified) is optional
  if (!config.home_meta) {
    config.home_meta = {};
  }

  // Content_Dir requires trailing slash
  if (config.content_dir[config.content_dir.length - 1] !== path.sep) {
    config.content_dir += path.sep;
  }

  // Load Middleware
  const authMiddleware = authenticate(config);
  const alwaysAuthenticate = authenticate(config, { required: true });
  const handleError = errorHandler(config);

  // Load Multiple-Use Pages
  const searchInit = routeSearch(config);
  const homeInit = routeHome(config);
  const wildcardInit = routeWildcard(config);
  const sitemapInit = routeSitemap(config);

  // New Express App
  const app = express();
  // Allow trust proxy to be configured for reverse proxy deployments (e.g. nginx, NPM)
  if (config.trust_proxy !== undefined) {
    app.set('trust proxy', config.trust_proxy);
  }
  const router = express.Router();

  // Set IP Address and Port
  if (env.HOST) {
    logger.warn('HOST is deprecated; use ADDRESS instead');
  }
  app.set('host', env.ADDRESS || env.HOST || '127.0.0.1');
  app.set('port', env.PORT || 8080);

  // set locale as date and time format
  moment.locale(config.locale);

  // Setup Views
  if (!config.theme_dir) {
    config.theme_dir = path.join(__dirname, '..', 'themes');
  }
  if (!config.theme_name) {
    config.theme_name = 'default';
  }
  if (!config.public_dir) {
    config.public_dir = path.join(
      config.theme_dir,
      config.theme_name,
      'public',
    );
  }
  const viewsDir = path.join(config.theme_dir, config.theme_name, 'templates');
  app.set('views', viewsDir);
  app.set('view engine', 'html');
  app.enable('view cache');
  app.engine('html', mustacheExpress(path.join(viewsDir, 'partials'), '.html'));

  // Setup Express
  if (requestLogging) {
    app.use(morgan('dev'));
  }

  // Generate CSP nonce per request
  app.use((req, res, next) => {
    res.locals.csp_nonce =
      config.csp_nonce === false
        ? ''
        : crypto.randomBytes(16).toString('base64');
    next();
  });

  const cspNonce = (req, res) => `'nonce-${res.locals.csp_nonce}'`;

  const cspDirectives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com'],
    styleSrc: ["'self'"],
    imgSrc: ["'self'", 'data:', 'https:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    frameSrc: ["'none'"],
    objectSrc: ["'none'"],
  };

  // Tell browsers to use HTTPS, unless serving plain HTTP for development
  // (null removes the directive helmet would otherwise add by default)
  const allowHttp = config.insecure_allow_http === true;
  cspDirectives.upgradeInsecureRequests = allowHttp ? null : [];

  // Google Analytics 4, as Google's CSP guide lists it: GA4 sends to regional
  // hosts such as region1.google-analytics.com.
  // Images are already allowed by img-src https:
  if (config.google_analytics_id) {
    cspDirectives.scriptSrc.push('https://*.googletagmanager.com');
    cspDirectives.connectSrc.push(
      'https://*.google-analytics.com',
      'https://*.analytics.google.com',
      'https://*.googletagmanager.com',
    );
  }

  // On unless set to false: the page hands this nonce to its scripts, and the
  // editor gives it to CodeMirror's <style> element
  if (config.csp_nonce !== false) {
    cspDirectives.scriptSrc.push(cspNonce);
    cspDirectives.styleSrc.push(cspNonce);
  }

  app.use(
    helmet({
      contentSecurityPolicy: { directives: cspDirectives },
      strictTransportSecurity: !allowHttp,
      crossOriginEmbedderPolicy: false,
    }),
  );
  // Maximum body request size 5mb. Anything above throws 'PayLoadTooLarge' error.
  app.use(body_parser.json({ limit: '5000kb' }));
  app.use(body_parser.urlencoded({ limit: '5000kb', extended: false }));
  app.use(cookie_parser());
  app.use(express.static(config.public_dir));
  if (config.theme_dir !== path.join(__dirname, '..', 'themes')) {
    router.use(
      express.static(path.join(config.theme_dir, config.theme_name, 'public')),
    );
  }
  router.use(
    config.image_url,
    express.static(path.join(config.content_dir, config.image_url)),
  );
  router.use(
    '/translations',
    express.static(path.normalize(path.join(__dirname, 'translations'))),
  );

  // Rate limiting - 200 requests per minute per IP. After the static files:
  // a page loads about 17 of them, so counting those stopped a reader after a
  // dozen pages, and everyone at once behind a proxy
  router.use(
    rateLimit({
      windowMs: RATE_LIMIT_WINDOW_MS,
      max: RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  // HTTP Authentication
  if (
    config.authentication === true ||
    config.authentication_for_edit ||
    config.authentication_for_read
  ) {
    const SessionFileStore = FileStore(session);
    app.use(
      session({
        store:
          sessionStore ??
          new SessionFileStore({
            path: './sessions',
            ttl: SESSION_TTL_SECONDS,
            retries: 0,
            reapInterval: SESSION_REAP_INTERVAL_SECONDS,
          }),
        secret: config.session_secret,
        name: 'raneto.sid',
        resave: false,
        saveUninitialized: false,
        cookie: {
          maxAge: COOKIE_MAX_AGE_MS,
          secure: env.NODE_ENV === 'production',
          httpOnly: true,
          sameSite: 'Lax',
        },
      }),
    );
    app.use(authReadonly(config));
    // OAuth2
    if (config.googleoauth === true) {
      app.use(passport.initialize());
      app.use(passport.session());
      router.use(oauth2.router(config));
      app.use(oauth2.template);
    }

    router.post('/rn-login', routeLogin(config));
    router.get('/logout', routeLogout(config));
    router.get('/login', routeLoginPage(config));
  }

  // Online Editor Routes
  if (config.allow_editing === true) {
    let middlewareToUse = authMiddleware;
    if (config.authentication_for_edit === true) {
      middlewareToUse = alwaysAuthenticate;
    }
    if (config.googleoauth === true) {
      middlewareToUse = oauth2.required;
    }

    router.post('/rn-edit', middlewareToUse, routePageEdit(config));
    router.post('/rn-delete', middlewareToUse, routePageDelete(config));
    router.post('/rn-add-page', middlewareToUse, routePageCreate(config));
    router.post(
      '/rn-add-category',
      middlewareToUse,
      routeCategoryCreate(config),
    );
  }

  // Select read-access middleware based on auth config
  let readMiddleware = (req, res, next) => next();
  if (config.googleoauth) {
    readMiddleware = oauth2.required;
  } else if (config.authentication_for_read) {
    readMiddleware = authMiddleware;
  }

  router.get('/sitemap.xml', readMiddleware, sitemapInit);
  router.get('/', readMiddleware, searchInit, homeInit);
  // Every other path, dots included (pages such as v1.2.md); the page route
  // serves only .md files and never a dotfile
  router.get(/^(.*)/, readMiddleware, wildcardInit);

  // Handle Errors
  router.use(handleError);
  app.use(config.prefix_url || '/', router);

  // Wrap App if base_url is set
  if (config.base_url !== '' && config.nowrap !== true) {
    const wrapApp = express();
    wrapApp.set('port', env.PORT || 8080);
    wrapApp.use(config.base_url, app);
    return wrapApp;
  } else {
    return app;
  }
}

// Exports
export default initialize;
