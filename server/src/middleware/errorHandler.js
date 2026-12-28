import { getEnv } from '../config/env.js';
import { sendError } from '../utils/response.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, `API route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err, _req, res, _next) {
  const env = getEnv();

  // Operational errors thrown deliberately via AppError
  if (err.isOperational) {
    return sendError(res, err.statusCode, err.message, err.errors || []);
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    return sendError(res, 400, `Invalid identifier format for field "${err.path}".`);
  }

  // Mongoose strict mode unknown field violation
  if (err.name === 'StrictModeError') {
    return sendError(res, 400, `Unexpected field "${err.path}" rejected by schema policy.`);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, 422, 'Database validation failed.', errors);
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const label = fields.length > 0 ? fields.join(', ') : 'record';
    return sendError(res, 409, `Duplicate value conflict for ${label}.`);
  }

  // Express JSON body too large
  if (err.type === 'entity.too.large') {
    return sendError(res, 413, 'Request payload exceeds the allowed size limit.');
  }

  // Malformed JSON
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Malformed JSON request body.');
  }

  if (!env.isProduction) {
    console.error('Unhandled server error:', err);
  }

  return sendError(res, 500, 'An unexpected server error occurred.');
}

