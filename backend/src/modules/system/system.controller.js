import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { getSystemOverview } from './system.service.js';

export async function systemOverviewController(req, res, next) {
  try {
    const overview = await getSystemOverview(req.traceId);
    res.status(200).json({
      success: true,
      data: overview,
      meta: {
        traceId: req.traceId,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function internalEchoController(req, res, next) {
  try {
    const timestamp = req.headers['x-service-timestamp'];
    const signature = req.headers['x-service-signature'];

    if (!timestamp || !signature) {
      throw new AppError(401, 'ERR_UNAUTHORIZED_SERVICE', 'Missing internal service authentication headers.');
    }

    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - Number(timestamp)) > 30) {
      throw new AppError(401, 'ERR_STALE_TIMESTAMP', 'Internal service timestamp expired.');
    }

    const expected = crypto
      .createHmac('sha256', env.INTERNAL_SERVICE_SECRET)
      .update(`GET:/api/v1/system/internal-echo:${timestamp}`)
      .digest('hex');

    if (!crypto.timingSafeEqual(Buffer.from(String(signature)), Buffer.from(expected))) {
      throw new AppError(403, 'ERR_INVALID_SIGNATURE', 'Invalid internal service signature.');
    }

    res.status(200).json({
      success: true,
      data: {
        service: 'smarterp-core-api',
        status: 'VERIFIED',
        message: 'AI Engine <-> Core ERP Backend communication verified.',
        timestamp: new Date().toISOString(),
      },
      meta: { traceId: req.traceId },
    });
  } catch (error) {
    next(error);
  }
}
