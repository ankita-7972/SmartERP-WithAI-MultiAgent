import { getSystemHealth } from './health.service.js';

export async function healthCheckController(req, res, next) {
  try {
    const health = await getSystemHealth(req.traceId);
    const httpStatus = health.overallStatus === 'UNHEALTHY' ? 503 : 200;

    res.status(httpStatus).json({
      success: health.overallStatus !== 'UNHEALTHY',
      data: health,
      meta: {
        traceId: req.traceId,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
}
