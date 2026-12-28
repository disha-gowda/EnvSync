import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(new AppError('Validation failed', 400, errors));
    }
    req.body = result.data;
    return next();
  };
}

export function validateObjectId(...paramNames) {
  return (req, _res, next) => {
    for (const name of paramNames) {
      const value = req.params[name];
      if (!value || !mongoose.Types.ObjectId.isValid(value)) {
        return next(new AppError(`Invalid identifier format for "${name}".`, 400));
      }
    }
    return next();
  };
}

