import app from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { redis } from './config/redis.js';

const server = app.listen(env.PORT, () => {
  logger.info(`SmartERP AI Core Backend listening on port ${env.PORT}`, {
    environment: env.NODE_ENV,
  });
});

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    try {
      await prisma.$disconnect();
      if (redis.status !== 'end') {
        redis.disconnect();
      }
      logger.info('Database and Redis connections closed.');
      process.exit(0);
    } catch (error) {
      logger.error('Error during graceful shutdown', { error: error.message });
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
