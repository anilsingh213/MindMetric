const test = require('node:test');
const assert = require('node:assert/strict');
const { issueCsrf, csrfProtection } = require('../src/middleware/csrf');

process.env.JWT_SECRET = 'test-secret-for-csrf-protection-at-least-32-characters';

function createToken() {
  let cookie;
  const res = { cookie: (name, value) => { if (name === 'mindmetric_csrf') cookie = value; } };
  const token = issueCsrf({}, res);
  return { token, cookie };
}
function run(req) {
  let nextCalled = false;
  let response;
  const res = { status(code) { response = { status: code }; return this; }, json(body) { response.body = body; return this; } };
  csrfProtection(req, res, () => { nextCalled = true; });
  return { nextCalled, response };
}

test('signed CSRF token passes when cookie and request header match', () => {
  const { token, cookie } = createToken();
  const result = run({ method: 'POST', cookies: { mindmetric_csrf: cookie }, get: name => name === 'x-csrf-token' ? token : undefined });
  assert.equal(result.nextCalled, true);
  assert.equal(result.response, undefined);
});

test('state-changing request without a CSRF token is rejected', () => {
  const result = run({ method: 'DELETE', cookies: {}, get: () => undefined });
  assert.equal(result.nextCalled, false);
  assert.equal(result.response.status, 403);
  assert.equal(result.response.body.error.code, 'CSRF_TOKEN_MISSING');
});

test('read-only requests do not require a CSRF token', () => {
  const result = run({ method: 'GET', cookies: {}, get: () => undefined });
  assert.equal(result.nextCalled, true);
});
