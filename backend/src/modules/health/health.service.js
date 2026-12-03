import crypto from 'node:crypto';
import axios from 'axios';
import { prisma } from '../../config/prisma.js';
import { redis } from '../../config/redis.js';
import { env } from '../../config/env.js';

function buildInternalHeaders(method, path) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const payload = `${method.toUpperCase()}:${path}:${timestamp}`;
  const signature = crypto
    .createHmac('sha256', env.INTERNAL_SERVICE_SECRET)
    .update(payload)
    .digest('hex');

  return {
    'X-Service-Timestamp': timestamp,
    'X-Service-Signature': signature,
  };
}

async function checkPostgres() {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'UP', latencyMs: Date.now() - start };
  } catch (error) {
    return { status: 'DOWN', latencyMs: Date.now() - start, error: error.message };
  }
}

async function checkRedis() {
  const start = Date.now();
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const pong = await redis.ping();
    return { status: pong === 'PONG' ? 'UP' : 'DEGRADED', latencyMs: Date.now() - start };
  } catch (error) {
    return { status: 'DOWN', latencyMs: Date.now() - start, error: error.message };
  }
}

async function checkAIEngine(traceId) {
  const start = Date.now();
  const path = '/internal/v1/ping';
  try {
    const headers = {
      ...buildInternalHeaders('GET', path),
      'X-Trace-Id': traceId,
    };
    const response = await axios.get(`${env.AI_ENGINE_URL}${path}`, {
      headers,
      timeout: 3000,
    });
    return {
      status: 'UP',
      latencyMs: Date.now() - start,
      details: response.data,
    };
  } catch (error) {
    return {
      status: 'DOWN',
      latencyMs: Date.now() - start,
      error: error.response?.data?.detail || error.message,
    };
  }
}

export async function getSystemHealth(traceId) {
  const [postgresql, redisStatus, aiEngine] = await Promise.all([
    checkPostgres(),
    checkRedis(),
    checkAIEngine(traceId),
  ]);

  const coreUp = postgresql.status === 'UP' && redisStatus.status === 'UP';
  const allUp = coreUp && aiEngine.status === 'UP';

  return {
    overallStatus: allUp ? 'HEALTHY' : coreUp ? 'DEGRADED' : 'UNHEALTHY',
    service: 'smarterp-core-api',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    dependencies: {
      postgresql,
      redis: redisStatus,
      aiEngine,
    },
  };
}
