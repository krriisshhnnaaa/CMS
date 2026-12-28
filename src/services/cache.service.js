import crypto from 'node:crypto';
import { getRedisClient } from '../config/redis.js';

const DEFAULT_FETCH_TTL_SECONDS = 600;

/**
 * Redis key builders and O(1) versioned cache operations.
 */
export const redisKeys = {
  refreshToken: (tokenHash) => `auth:refresh:${tokenHash}`,
  revokedJwt: (jti) => `auth:revoked:${jti}`,
  accountLookup: (accountGuid) => `guid:account:${accountGuid}`,
  apiKeyLookup: (keyHash) => `auth:apikey:${keyHash}`,
  cacheVersion: (accountGuid, websiteId, category) =>
    `cache:ver:${accountGuid}:${websiteId}:${category}`,
  fetchCache: (accountGuid, websiteId, category, version, queryHash) =>
    `cache:f:${accountGuid}:${websiteId}:${category}:v${version}:${queryHash}`,
  rateLimit: (scope, identifier) => `rl:${scope}:${identifier}`,
};

/**
 * Produces a deterministic short hash for fetch query parameters.
 * @param {Record<string, unknown>} queryObj
 * @returns {string}
 */
export function hashQuery(queryObj) {
  const normalized = Object.keys(queryObj)
    .sort()
    .reduce((acc, key) => {
      if (queryObj[key] !== undefined) {
        acc[key] = queryObj[key];
      }
      return acc;
    }, {});
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex').slice(0, 16);
}

/**
 * Reads the current monotonic cache version epoch for a website + category.
 * @param {string} accountGuid
 * @param {string} websiteId
 * @param {string} category
 * @returns {Promise<string>}
 */
export async function getCategoryCacheVersion(accountGuid, websiteId, category) {
  const redis = getRedisClient();
  const ver = await redis.get(redisKeys.cacheVersion(accountGuid, websiteId, category));
  return ver || '1';
}

/**
 * Bumps the category cache version in O(1), invalidating all prior paginated/filtered keys.
 * @param {string} accountGuid
 * @param {string} websiteId
 * @param {string} category
 * @returns {Promise<number>}
 */
export async function invalidateCategoryCache(accountGuid, websiteId, category) {
  const redis = getRedisClient();
  return redis.incr(redisKeys.cacheVersion(accountGuid, websiteId, category));
}

/**
 * Reads a cached JSON payload for a fetch query.
 * @param {string} key
 * @returns {Promise<unknown | null>}
 */
export async function getCachedJson(key) {
  const redis = getRedisClient();
  const raw = await redis.get(key);
  return raw ? JSON.parse(raw) : null;
}

/**
 * Stores a JSON payload in Redis with TTL.
 * @param {string} key
 * @param {unknown} value
 * @param {number} [ttlSeconds]
 */
export async function setCachedJson(key, value, ttlSeconds = DEFAULT_FETCH_TTL_SECONDS) {
  const redis = getRedisClient();
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
}
