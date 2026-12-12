const jwt = require('jsonwebtoken');
const { badRequest, unauthorized } = require('./errors');

const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

// Simulated identity provider: anyone can "log in" with a username (fictional environment).
// The resulting JWT's `sub` claim is the identity used for ownership checks.
function issueToken(secret, username) {
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    throw badRequest('username must be 3-30 chars: letters, digits, underscore', { field: 'username' });
  }
  return jwt.sign({ sub: username }, secret, { expiresIn: '2h' });
}

function requireAuth(secret) {
  return (req, _res, next) => {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized());
    try {
      req.user = { id: jwt.verify(token, secret).sub };
      next();
    } catch {
      next(unauthorized('Invalid or expired token'));
    }
  };
}

module.exports = { issueToken, requireAuth };
