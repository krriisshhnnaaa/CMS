import { getRedisClient } from '../config/redis.js';
import { redisKeys } from '../services/cache.service.js';
import { Errors } from '../utils/appError.js';

/**
 * Creates a Redis-backed fixed-window rate limiter middleware.
 * @param {{ scope: string, maxRequests: number, windowSeconds?: number }} options
 * @returns {import('express').RequestHandler}
 */
export function createRateLimiter({ scope, maxRequests, windowSeconds = 60 }) {
  return async (req, res, next) => {
    try {
      const redis = getRedisClient();
      const identity = req.auth?.accountGuid || req.ip || 'anonymous';
      const windowBucket = Math.floor(Date.now() / (windowSeconds * 1000));
      const key = `${redisKeys.rateLimit(scope, identity)}:${windowBucket}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }

      const remaining = Math.max(0, maxRequests - count);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (count > maxRequests) {
        res.setHeader('Retry-After', String(windowSeconds));
        return next(Errors.rateLimit(`Rate limit exceeded for ${scope}`));
      }

      return next();
    } catch (err) {
      // Fail open if Redis is temporarily unavailable so traffic is not silently broken
      return next();
    }
  };
}
