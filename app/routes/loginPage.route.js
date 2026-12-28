import { safeNextPath } from '../functions/loginRedirect.js';

function routeLoginPage(config) {
  return function (req, res) {
    return res.render('login', {
      config,
      layout: null,
      lang: config.lang,
      rtl_layout: config.rtl_layout,
      googleoauth: config.googleoauth,
      next: safeNextPath(req.query.next),
    });
  };
}

// Exports
export default routeLoginPage;
