import { AppError } from '../utils/AppError.js';
import { FORBIDDEN_SECRET_FIELD_NAMES } from '../utils/constants.js';

function findForbiddenField(obj, path = '') {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      const hit = findForbiddenField(obj[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }

  for (const [key, val] of Object.entries(obj)) {
    const normalized = key.toLowerCase();
    const currentPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_SECRET_FIELD_NAMES.has(normalized)) {
      return currentPath;
    }
    const nested = findForbiddenField(val, currentPath);
    if (nested) return nested;
  }
  return null;
}

/**
 * Defense-in-depth middleware: immediately rejects any request payload containing
 * fields that look like raw environment variable values or raw .env content.
 */
export function rejectSecretFields(req, _res, next) {
  const hit = findForbiddenField(req.body);
  if (hit) {
    return next(
      new AppError(
        `Security policy violation: field "${hit}" is forbidden. EnvSync accepts sanitized metadata only and never stores secret values.`,
        400,
        [{ field: hit, message: 'Raw environment variable values are strictly prohibited.' }]
      )
    );
  }
  return next();
}

