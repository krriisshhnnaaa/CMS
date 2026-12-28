import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getRedisClient } from '../config/redis.js';
import { resolveApiKey } from '../services/website.service.js';
import { redisKeys } from '../services/cache.service.js';
import { Errors } from '../utils/appError.js';

/**
 * Authenticates requests using either a JWT Bearer token or a Website API Key.
 * @param {{ allowReadKey?: boolean, allowApiKey?: boolean }} [options]
 * @returns {import('express').RequestHandler}
 */
export function requireAuth({ allowReadKey = false, allowApiKey = true } = {}) {
  return async (req, _res, next) => {
    try {
      const apiKeyHeader = req.get('x-api-key');
      const authHeader = req.get('authorization') || '';
      const headerGuid = req.get('x-account-guid');

      if (apiKeyHeader && allowApiKey) {
        const keyMeta = await resolveApiKey(apiKeyHeader);
        if (!keyMeta) {
          return next(Errors.unauthorized('Invalid Website API key'));
        }
        if (headerGuid && headerGuid !== keyMeta.accountGuid) {
          return next(Errors.forbidden('x-account-guid does not match API key owner'));
        }
        if (!allowReadKey && keyMeta.scope !== 'write') {
          return next(Errors.forbidden('Read-only API key cannot perform write operations'));
        }
        req.auth = {
          type: 'api_key',
          accountGuid: keyMeta.accountGuid,
          websiteId: keyMeta.websiteId,
          scope: keyMeta.scope,
        };
        return next();
      }

      if (!authHeader.startsWith('Bearer ')) {
        return next(Errors.unauthorized('Missing Bearer token or x-api-key header'));
      }

      const token = authHeader.slice(7).trim();
      const claims = jwt.verify(token, env.jwt.accessSecret);

      if (claims.jti) {
        const redis = getRedisClient();
        const revoked = await redis.get(redisKeys.revokedJwt(claims.jti));
        if (revoked) {
          return next(Errors.unauthorized('Access token has been revoked'));
        }
      }

      if (headerGuid && headerGuid !== claims.accountGuid) {
        return next(Errors.forbidden('x-account-guid does not match authenticated account'));
      }

      req.auth = {
        type: 'jwt',
        userId: claims.sub,
        accountGuid: claims.accountGuid,
        role: claims.role,
        jti: claims.jti,
        exp: claims.exp,
      };
      return next();
    } catch (err) {
      if (err?.name === 'TokenExpiredError' || err?.name === 'JsonWebTokenError') {
        return next(Errors.unauthorized('Invalid or expired access token'));
      }
      return next(err);
    }
  };
}
