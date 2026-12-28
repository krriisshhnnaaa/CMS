import { createApp } from './app.js';
import { env } from './config/env.js';
import { initFirebase } from './config/firebase.js';
import { getRedisClient, closeRedis } from './config/redis.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  initFirebase();
  const redis = getRedisClient();
  try {
    await redis.connect();
  } catch (err) {
    logger.warn('Redis unavailable during startup; continuing in degraded mode', {
      message: err.message,
    });
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info('CMS server listening', { port: env.port, env: env.nodeEnv });
  });

  const shutdown = async (signal) => {
    logger.info('Shutting down CMS server', { signal });
    server.close(async () => {
      await closeRedis();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal startup error', { message: err.message, stack: err.stack });
  process.exit(1);
});
