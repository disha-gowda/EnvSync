import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { getEnv } from '../config/env.js';
import { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../utils/constants.js';

export function signAuthToken(userId) {
  const env = getEnv();
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export function issueSessionCookies(res, userId) {
  const env = getEnv();
  const token = signAuthToken(userId);
  const csrfToken = crypto.randomBytes(32).toString('hex');

  const baseOptions = {
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  };

  res.cookie(AUTH_COOKIE_NAME, token, {
    ...baseOptions,
    httpOnly: true,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...baseOptions,
    httpOnly: false,
  });

  return csrfToken;
}

export function clearSessionCookies(res) {
  const env = getEnv();
  const options = {
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
  };
  res.clearCookie(AUTH_COOKIE_NAME, { ...options, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...options, httpOnly: false });
}

export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const env = getEnv();
    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError('Session expired or invalid. Please log in again.', 401));
    }

    const user = await User.findById(decoded.sub).select('-passwordHash');
    if (!user) {
      return next(new AppError('Account no longer exists.', 401));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Double-submit cookie CSRF protection for authenticated state-changing requests.
 */
export function verifyCsrf(req, _res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (!cookieToken || !headerToken || typeof headerToken !== 'string') {
    return next(new AppError('Missing CSRF security token. Please refresh and try again.', 403));
  }

  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return next(new AppError('Invalid CSRF security token.', 403));
  }

  return next();
}

