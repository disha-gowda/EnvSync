import { ActivityLog } from '../models/ActivityLog.js';
import { FORBIDDEN_SECRET_FIELD_NAMES } from '../utils/constants.js';

function sanitizeDetails(input) {
  if (!input || typeof input !== 'object') return {};
  if (Array.isArray(input)) {
    return input.map((item) => (typeof item === 'object' ? sanitizeDetails(item) : item));
  }
  const clean = {};
  for (const [key, val] of Object.entries(input)) {
    if (FORBIDDEN_SECRET_FIELD_NAMES.has(key.toLowerCase())) continue;
    clean[key] = val && typeof val === 'object' ? sanitizeDetails(val) : val;
  }
  return clean;
}

export async function logActivity({ userId, projectId = null, environmentId = null, action, details = {} }) {
  try {
    await ActivityLog.create({
      userId,
      projectId,
      environmentId,
      action,
      sanitizedDetails: sanitizeDetails(details),
    });
  } catch (err) {
    // Activity logging should never break primary business operations
    console.error('Activity log write failed:', err.message);
  }
}

