import crypto from 'node:crypto';
import { logger } from '../config/logger.js';

export class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export function attachTraceId(req, res, next) {
  const traceId = req.headers['x-trace-id'] || `tr_${crypto.randomUUID()}`;
  req.traceId = traceId;
  res.setHeader('X-Trace-Id', traceId);
  next();
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'ERR_ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} does not exist.`,
      traceId: req.traceId,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'ERR_INTERNAL_SERVER';

  if (statusCode >= 500) {
    logger.error('Unhandled API error', {
      traceId: req.traceId,
      path: req.originalUrl,
      method: req.method,
      error: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    });
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: statusCode >= 500 && process.env.NODE_ENV === 'production'
        ? 'An unexpected internal error occurred.'
        : err.message,
      details: err.details || undefined,
      traceId: req.traceId,
    },
  });
}
