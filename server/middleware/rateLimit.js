// Rate limiter supporting two modes:
// 1) 'perIp' - token-bucket per key (default behavior of earlier implementation)
// 2) 'uniqueUsers' - limit number of distinct users/keys seen in a sliding window
// NOTE: This in-memory limiter is only suitable for single-process deployments.
// For production / clustered setups, use a shared store (Redis) or external rate limiting.
module.exports = function createRateLimiter(options = {}) {
  const limit = Number(options.limit) || 1000;
  const windowMs = Number(options.windowMs) || 1000;
  const mode = options.mode || 'uniqueUsers'; // 'perIp' or 'uniqueUsers'
  const keyGenerator =
    options.keyGenerator ||
    (function defaultKeyGen(req) {
      if (req && req.user && req.user.id) return String(req.user.id);
      if (req && req.headers && req.headers['x-user-id']) return String(req.headers['x-user-id']);
      return (req && req.ip) || (req && req.connection && req.connection.remoteAddress) || 'global';
    });

  const cleanupIntervalMs = options.cleanupIntervalMs || Math.max(5000, windowMs * 10);

  // Token-bucket storage for perIp mode
  const buckets = new Map();

  // Window tracking for uniqueUsers mode
  let windowStart = Date.now();
  let seenKeys = new Set();

  // Periodic cleanup
  const cleaner = setInterval(() => {
    const now = Date.now();
    if (mode === 'perIp') {
      for (const [key, entry] of buckets.entries()) {
        if (now - entry.last > windowMs * 10) buckets.delete(key);
      }
    } else {
      if (now - windowStart > windowMs * 10) {
        windowStart = now;
        seenKeys = new Set();
      }
    }
  }, cleanupIntervalMs);
  if (cleaner.unref) cleaner.unref();

  return function rateLimiter(req, res, next) {
    try {
      const now = Date.now();

      if (mode === 'perIp') {
        const key = keyGenerator(req);
        let entry = buckets.get(key);
        if (!entry) {
          entry = { tokens: limit - 1, last: now };
          buckets.set(key, entry);
          return next();
        }

        const elapsed = now - entry.last;
        if (elapsed > 0) {
          const refill = (elapsed / windowMs) * limit;
          entry.tokens = Math.min(limit, entry.tokens + refill);
          entry.last = now;
        }

        if (entry.tokens >= 1) {
          entry.tokens -= 1;
          return next();
        }

        const retryAfterSeconds = Math.ceil((1 - entry.tokens) * (windowMs / limit) / 1000) || 1;
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({ error: 'Too many requests, please try again later.' });
      }

      // uniqueUsers mode
      if (now - windowStart >= windowMs) {
        windowStart = now;
        seenKeys = new Set();
      }

      const key = keyGenerator(req);
      if (!seenKeys.has(key)) {
        if (seenKeys.size >= limit) {
          res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000) || 1));
          return res.status(429).json({ error: 'Too many distinct users in this time window, please try again shortly.' });
        }
        seenKeys.add(key);
      }

      return next();
    } catch (e) {
      // Fail open on any error
      // eslint-disable-next-line no-console
      console.error('Rate limiter error', e);
      return next();
    }
  };
};
