import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let redisClient = null;

/**
 * Returns the singleton Redis client instance, initializing it lazily.
 * @returns {Redis}
 */
export function getRedisClient() {
  if (!redisClient) {
    redisClient = new Redis(env.redis.url, {
      lazyConnect: true,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });

    redisClient.on('error', (err) => {
      logger.error('Redis connection error', { message: err.message });
    });

    redisClient.on('connect', () => {
      logger.info('Redis connected');
    });
  }
  return redisClient;
}

/**
 * Verifies Redis connectivity.
 * @returns {Promise<boolean>}
 */
export async function pingRedis() {
  const client = getRedisClient();
  const pong = await client.ping();
  return pong === 'PONG';
}

/**
 * Gracefully closes the Redis connection.
 */
export async function closeRedis() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
