import { isValidAccountGuid } from '../utils/guid.js';
import { Errors } from '../utils/appError.js';

/**
 * Validates the 16-character Account GUID header when present (or required).
 * @param {{ required?: boolean }} [options]
 * @returns {import('express').RequestHandler}
 */
export function validateGuidHeader({ required = false } = {}) {
  return (req, _res, next) => {
    const guid = req.get('x-account-guid');
    if (!guid) {
      if (required) {
        return next(Errors.validation('Missing required x-account-guid header'));
      }
      return next();
    }
    if (!isValidAccountGuid(guid)) {
      return next(Errors.validation('Invalid account GUID format; expected 16 alphanumeric characters'));
    }
    return next();
  };
}
