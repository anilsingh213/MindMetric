const crypto = require('crypto');

const COOKIE = 'mindmetric_csrf';
const HEADER = 'x-csrf-token';

function signature(value) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
}
function issueCsrf(req, res) {
  const nonce = crypto.randomBytes(32).toString('hex');
  const token = nonce + '.' + signature(nonce);
  res.cookie(COOKIE, token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAME_SITE === 'none',
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
    path: '/api',
    maxAge: 2 * 60 * 60 * 1000
  });
  return token;
}
function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookie = req.cookies?.[COOKIE];
  const header = req.get(HEADER);
  const cookieBytes = Buffer.from(typeof cookie === 'string' ? cookie : '');
  const headerBytes = Buffer.from(typeof header === 'string' ? header : '');
  const matches = cookieBytes.length > 0 && cookieBytes.length === headerBytes.length && crypto.timingSafeEqual(cookieBytes, headerBytes);
  if (!matches) {
    return res.status(403).json({ success: false, error: { code: 'CSRF_TOKEN_MISSING', message: 'Security token missing or invalid. Refresh and try again.' }, message: 'Security token missing or invalid. Refresh and try again.', requestId: req.requestId });
  }
  const parts = cookie.split('.');
  if (parts.length !== 2 || !/^[a-f0-9]{64}$/.test(parts[0]) || !/^[a-f0-9]{64}$/.test(parts[1])) {
    return res.status(403).json({ success: false, error: { code: 'CSRF_TOKEN_INVALID', message: 'Security token invalid. Refresh and try again.' }, message: 'Security token invalid. Refresh and try again.', requestId: req.requestId });
  }
  const expected = Buffer.from(signature(parts[0]));
  const supplied = Buffer.from(parts[1]);
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(403).json({ success: false, error: { code: 'CSRF_TOKEN_INVALID', message: 'Security token invalid. Refresh and try again.' }, message: 'Security token invalid. Refresh and try again.', requestId: req.requestId });
  }
  next();
}
module.exports = { issueCsrf, csrfProtection };
