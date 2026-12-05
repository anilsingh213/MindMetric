'use strict';
const crypto = require('crypto');
const startedAt = new Date();
const totals = { requests: 0, successful: 0, clientErrors: 0, serverErrors: 0, totalDurationMs: 0, slowRequests: 0 };
function requestContext(req, res, next) {
  const requestId = crypto.randomUUID();
  const started = process.hrtime.bigint();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Cache-Control', 'no-store');
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    totals.requests += 1; totals.totalDurationMs += durationMs;
    if (res.statusCode < 400) totals.successful += 1;
    else if (res.statusCode < 500) totals.clientErrors += 1;
    else totals.serverErrors += 1;
    if (durationMs >= 1000) totals.slowRequests += 1;
    if (res.statusCode >= 500 || durationMs >= 1000) console.warn(JSON.stringify({
      level: res.statusCode >= 500 ? 'error' : 'warn',
      event: res.statusCode >= 500 ? 'http.server_error' : 'http.slow_request',
      requestId, method: req.method, status: res.statusCode, durationMs: Math.round(durationMs)
    }));
  });
  next();
}
function safeTokenMatch(expected, provided) {
  if (!expected || !provided) return false;
  const left = Buffer.from(String(expected)), right = Buffer.from(String(provided));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function metricsSnapshot() {
  return { service:'MindMetric API', startedAt:startedAt.toISOString(), uptimeSeconds:Math.floor(process.uptime()),
    node:process.version, memoryBytes:process.memoryUsage(), requests:{...totals,
      averageDurationMs:totals.requests?Math.round(totals.totalDurationMs/totals.requests):0} };
}
module.exports = { requestContext, safeTokenMatch, metricsSnapshot };
