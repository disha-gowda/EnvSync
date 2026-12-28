export function sendSuccess(res, statusCode = 200, message = 'OK', data = null) {
  const payload = {
    success: true,
    message,
  };
  if (data !== null) {
    payload.data = data;
  }
  return res.status(statusCode).json(payload);
}

export function sendError(res, statusCode = 500, message = 'Internal server error', errors = []) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

