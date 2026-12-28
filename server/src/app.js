import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { sendSuccess, sendError } from './utils/response.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import environmentRoutes from './routes/environmentRoutes.js';
import {
  ruleRouter,
  snapshotRouter,
  reportRouter,
  dashboardRouter,
  activityRouter,
} from './routes/resourceRoutes.js';

export function createApp() {
  const app = express();
  const env = getEnv();

  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // Restricted CORS with credentials support
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.clientOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  // Body parsing with strict size limit (metadata only, never large raw files)
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  // Rate limiting
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.authRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please try again in 15 minutes.',
      errors: [],
    },
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.apiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many API requests. Please slow down and try again shortly.',
      errors: [],
    },
  });

  app.use('/api/v1', apiLimiter);

  // Health endpoint
  app.get('/api/v1/health', (_req, res) => {
    const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    return sendSuccess(res, 200, 'EnvSync API is healthy.', {
      status: 'ok',
      service: 'envsync-api',
      database: dbState,
      timestamp: new Date().toISOString(),
    });
  });

  // Feature routes
  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/projects', projectRoutes);
  app.use('/api/v1/environments', environmentRoutes);
  app.use('/api/v1/rules', ruleRouter);
  app.use('/api/v1/snapshots', snapshotRouter);
  app.use('/api/v1/reports', reportRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/activity', activityRouter);

  // CORS rejection fallback
  app.use((err, _req, res, next) => {
    if (err?.message === 'Origin not allowed by CORS policy') {
      return sendError(res, 403, 'Request origin is not permitted by CORS policy.');
    }
    return next(err);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

