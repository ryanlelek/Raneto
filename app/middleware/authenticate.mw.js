import { refuseLoggedOut } from '../functions/loginRedirect.js';

function middlewareAuthenticate(config, { required = false } = {}) {
  if (required || config.authentication === true) {
    return function (req, res, next) {
      if (!req.session.loggedIn) {
        refuseLoggedOut(config, req, res);
        return;
      }
      return next();
    };
  }

  // No Authentication Required
  return function (req, res, next) {
    return next();
  };
}

// Exports
export default middlewareAuthenticate;
