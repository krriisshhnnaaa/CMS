import { Errors } from '../utils/appError.js';

/**
 * Validates req[source] against a Zod schema and replaces it with the parsed output.
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body' | 'query' | 'params'} [source]
 * @returns {import('express').RequestHandler}
 */
export function validateRequest(schema, source = 'body') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(Errors.validation('Request validation failed', details));
    }
    req[source] = parsed.data;
    return next();
  };
}
