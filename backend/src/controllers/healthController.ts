/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import path from 'node:path';
import type { Request, Response } from 'express';
import type { WeyvoraDb } from '../../database/models/ledgerTypes.ts';
import {
  createEmptySepoliaBucket,
  createInitialDemoBucket,
} from '../../database/migrations/initialSeed.ts';
import { DB_PATH, resolveMode, saveDb } from '../../database/schema/ledgerStore.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createHealthController(db: WeyvoraDb, allowedOrigins: Set<string>) {
  return {
    getHealth: (_req: Request, res: Response): void => {
      res.json({
        status: 'ok',
        persistence: 'shared-json-ledger',
        dbPath: path.basename(DB_PATH),
        corsAllowedOrigins: Array.from(allowedOrigins),
        sepoliaInvoices: db.sepolia.invoices.length,
        demoInvoices: db.demo.invoices.length,
        timestamp: new Date().toISOString(),
      });
    },

    getState: (req: Request, res: Response): void => {
      const mode = resolveMode(req.query.mode);
      res.json(db[mode]);
    },

    markNotificationsRead: (req: Request, res: Response): void => {
      const mode = resolveMode(req.body?.mode);
      const bucket = db[mode];
      bucket.notifications.forEach((n) => {
        n.read = true;
      });
      saveDb(db);
      broadcastSync(mode);
      res.json({ ok: true });
    },

    resetDemo: (_req: Request, res: Response): void => {
      db.demo = createInitialDemoBucket();
      saveDb(db);
      broadcastSync('demo');
      res.json({ ok: true });
    },

    clearSepolia: (_req: Request, res: Response): void => {
      db.sepolia = createEmptySepoliaBucket();
      saveDb(db);
      broadcastSync('sepolia');
      res.json({ ok: true });
    },
  };
}
