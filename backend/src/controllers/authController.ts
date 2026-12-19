/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  ensureUserAndMerchantSession,
  registerMerchantProfileInDb,
  resolveMode,
} from '../../database/schema/ledgerStore.ts';
import { validateAndNormalizeAddress } from '../config/blockchain.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createAuthController() {
  return {
    getSession: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        const mode = resolveMode(req.query.mode);
        const uid = req.user!.uid;
        const email = req.user!.email ?? '';
        const session = await ensureUserAndMerchantSession(uid, email, mode);
        res.json({
          authenticated: true,
          user: {
            uid: session.user.uid,
            email: session.user.email,
            name: typeof req.user?.name === 'string' ? req.user.name : undefined,
          },
          merchant: {
            registered: session.registered,
            profile: session.profile,
          },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to verify merchant session.';
        res.status(500).json({ error: message });
      }
    },

    registerMerchant: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        const mode = resolveMode(req.body?.mode);
        const rawUpdates = req.body?.profile || {};
        const updates: Record<string, unknown> = { ...rawUpdates };

        if (updates.settlementAddress !== undefined) {
          const trimmedAddress = String(updates.settlementAddress).trim();
          if (trimmedAddress !== '') {
            const addressCheck = validateAndNormalizeAddress(
              trimmedAddress,
              'Merchant settlement address',
              { allowZero: false }
            );
            if (!addressCheck.valid) {
              res.status(400).json({ error: addressCheck.error });
              return;
            }
            updates.settlementAddress = addressCheck.address;
          } else {
            updates.settlementAddress = '';
          }
        }

        const result = await registerMerchantProfileInDb({
          uid: req.user!.uid,
          authEmail: req.user!.email ?? '',
          mode,
          updates,
        });

        broadcastSync(mode);
        res.json({
          authenticated: true,
          user: result.user,
          merchant: {
            registered: true,
            profile: result.profile,
          },
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to register merchant profile.';
        res.status(500).json({ error: message });
      }
    },
  };
}
