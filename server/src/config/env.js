import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const port = Number(process.env.PORT || 5000);
  const mongoUri = process.env.MONGODB_URI || '';
  const jwtSecret = process.env.JWT_SECRET || '';
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
  const clientOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port,
    mongoUri,
    jwtSecret,
    jwtExpiresIn,
    clientOrigins,
    authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || (nodeEnv === 'test' ? 1000 : 30)),
    apiRateLimitMax: Number(process.env.API_RATE_LIMIT_MAX || (nodeEnv === 'test' ? 5000 : 300)),
  };
}

export function validateRequiredEnv() {
  const env = getEnv();
  const missing = [];

  if (!env.mongoUri) {
    missing.push(
      'MONGODB_URI is required (e.g., mongodb://localhost:27017/envsync or your MongoDB Atlas URI).'
    );
  }
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    missing.push('JWT_SECRET is required and must be at least 32 characters long.');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid server configuration:\n- ${missing.join('\n- ')}\nCopy server/.env.example to server/.env and configure these values.`
    );
  }

  return env;
}

