
'use strict';

// Middleware that protects pages requiring authentication.
// Only users with an active login session can access these pages.
function requireAuth(req, res, next) {

  // Check whether the session contains an authenticated user's ID.
  if (req.session && req.session.userId) {

    // Allow the request to continue to the protected page.
    return next();
  }

  // Redirect visitors who are not logged in to the login page.
  return res.redirect('/login');
}

// Export the middleware so server.js can use it.
module.exports = requireAuth;
