import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { env } from './env.js';
import { logger } from './logger.js';

const redisOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: true,
  retryStrategy(times) {
    if (times > 3) {
      return null; // Stop aggressive retries during health checks when Redis is offline
    }
    return Math.min(times * 200, 1000);
  },
};

export const redis = new Redis(redisOptions);

redis.on('error', (err) => {
  logger.warn('Redis connection warning', { error: err.message });
});

export function createBullQueue(name) {
  return new Queue(name, {
    connection: {
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      password: env.REDIS_PASSWORD || undefined,
    },
  });
}
