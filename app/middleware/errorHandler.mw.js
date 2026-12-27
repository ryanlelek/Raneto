// Error-Handling Middleware
import getAuthContext from '../functions/getAuthContext.js';
import menuPages from '../functions/menuPages.js';

function errorHandler(config) {
  // A site that needs a login to read shows its pages only to those logged in.
  // Reading needs a login with authentication_for_read, with Google OAuth,
  // and with authentication on for everything (authentication_for_edit false)
  const readNeedsLogin = Boolean(
    config.authentication_for_read ||
    config.googleoauth ||
    (config.authentication === true &&
      config.authentication_for_edit === false),
  );

  return async function (err, req, res, _next) {
    const status = err.status || 500;

    // The menu, so a missing page still leads somewhere. Without it if the
    // reader may not see the pages, or if listing them fails too.
    let pages = [];
    if (!readNeedsLogin || req.session?.loggedIn) {
      try {
        pages = await menuPages(config, null);
      } catch {
        pages = [];
      }
    }

    res.status(status);
    res.render('error', {
      config,
      pages,
      status: err.status,
      message: config.lang.error[status] || 'An unexpected error occurred',
      error: {},
      body_class: 'page-error',
      lang: config.lang,
      ...getAuthContext(config, req.session),
    });
  };
}

// Exports
export default errorHandler;
