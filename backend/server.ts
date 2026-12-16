/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { DB_PATH, loadDb } from './database/schema/ledgerStore.ts';
import { getAllowedCorsOrigins } from './src/config/cors.ts';
import {
  apiErrorHandler,
  apiNotFoundHandler,
  createApiCorsAndLoggingMiddleware,
} from './src/middleware/apiMiddleware.ts';
import { createApiRouter } from './src/routes/apiRoutes.ts';
import { startSseHeartbeat } from './src/services/sseService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '..', 'frontend');
const FRONTEND_DIST_DIR = path.resolve(FRONTEND_DIR, 'dist');

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const db = loadDb();
  const allowedOrigins = getAllowedCorsOrigins();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // CORS, cache-control, and diagnostic logging for /api routes
  app.use('/api', createApiCorsAndLoggingMiddleware(allowedOrigins));
  startSseHeartbeat();
  app.use('/api', createApiRouter(db, allowedOrigins));
  app.use('/api', apiNotFoundHandler);
  app.use('/api', apiErrorHandler);

  // Mount Vite middleware in development, or serve static frontend/dist in production / Render
  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: FRONTEND_DIR,
      configFile: path.resolve(FRONTEND_DIR, 'vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(FRONTEND_DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(FRONTEND_DIST_DIR, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[WEYVORA] Server listening on http://0.0.0.0:${port} | DB=${DB_PATH} | CORS=[${Array.from(allowedOrigins).join(', ')}]`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start WEYVORA server:', err);
  process.exit(1);
});
