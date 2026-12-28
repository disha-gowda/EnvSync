import { validateRequiredEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    const env = validateRequiredEnv();
    await connectDatabase(env.mongoUri);
    console.log('[EnvSync] Connected to MongoDB successfully.');

    const app = createApp();
    const server = app.listen(env.port, () => {
      console.log(`[EnvSync] API server listening on http://localhost:${env.port}`);
      console.log(`[EnvSync] Health check: http://localhost:${env.port}/api/v1/health`);
    });

    const shutdown = async (signal) => {
      console.log(`[EnvSync] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[EnvSync] Startup failed:', err.message);
    process.exit(1);
  }
}

startServer();

