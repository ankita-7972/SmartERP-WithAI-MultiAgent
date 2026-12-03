import { AppError } from './errorHandler.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        issue: issue.message,
      }));
      return next(new AppError(400, 'ERR_VALIDATION_FAILED', 'Request validation failed.', details));
    }
    req[source] = result.data;
    return next();
  };
}
