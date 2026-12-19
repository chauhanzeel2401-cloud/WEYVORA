/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  clearModeDataInDb,
  getModeBucket,
  getOrCreateUser,
  markNotificationsReadInDb,
  resolveMode,
} from '../../database/schema/ledgerStore.ts';
import { inspectDatabaseSchema } from '../../database/migrations/initDatabase.ts';
import { getConnectionInfo, pool } from '../../../src/db/index.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createHealthController(allowedOrigins: Set<string>) {
  return {
    getHealth: async (_req: Request, res: Response): Promise<void> => {
      const info = getConnectionInfo();
      const persistence =
        info.source === 'SQL_HOST' && info.host === 'unix-socket'
          ? 'postgresql-cloudsql'
          : 'postgresql';
      try {
        await pool.query('SELECT 1');
        const schema = await inspectDatabaseSchema();
        const statusCode = schema.isReady ? 200 : 503;
        res.status(statusCode).json({
          status: schema.isReady ? 'ok' : 'degraded',
          persistence,
          database: 'connected',
          tablesReady: schema.isReady,
          missingTables: schema.missingTables,
          corsAllowedOrigins: Array.from(allowedOrigins),
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        console.error('[WEYVORA HEALTH] PostgreSQL check failed:', err);
        res.status(503).json({
          status: 'error',
          persistence,
          database: 'unreachable',
          tablesReady: false,
          corsAllowedOrigins: Array.from(allowedOrigins),
          timestamp: new Date().toISOString(),
        });
      }
    },

    getState: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.query.mode);
        const bucket = await getModeBucket(mode);
        res.json(bucket);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load workspace state.';
        res.status(500).json({ error: message });
      }
    },

    markNotificationsRead: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        await markNotificationsReadInDb(mode);
        broadcastSync(mode);
        res.json({ ok: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to update notifications.';
        res.status(500).json({ error: message });
      }
    },

    resetDemo: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        await clearModeDataInDb('demo');
        broadcastSync('demo');
        res.json({ ok: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to reset demo data.';
        res.status(500).json({ error: message });
      }
    },

    clearSepolia: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        await clearModeDataInDb('sepolia');
        broadcastSync('sepolia');
        res.json({ ok: true });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to clear Sepolia records.';
        res.status(500).json({ error: message });
      }
    },
  };
}
