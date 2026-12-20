import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { apiNotFound, errorHandler } from './middleware/error-handler.js';
import { healthRouter } from './modules/health/health.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';

export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  const api = express.Router();
  api.use('/health', healthRouter);
  api.use('/media', mediaRouter);
  api.use(apiNotFound);
  app.use('/api', api);

  // Production: serve the React build from the same port as the API.
  if (config.isProduction) {
    const indexHtml = path.join(config.webDistDir, 'index.html');
    if (existsSync(indexHtml)) {
      app.use(express.static(config.webDistDir));
      // SPA fallback for client-side routes.
      app.get('/{*splat}', (_req, res) => res.sendFile(indexHtml));
    } else {
      console.warn(`[server] Web build not found at ${config.webDistDir}. Run "npm run build" first.`);
    }
  }

  app.use(errorHandler);
  return app;
}
