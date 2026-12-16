/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Response } from 'express';
import type { AppMode, RefundRecord } from '../../database/models/ledgerTypes.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { getOrCreateUser, processRefundInDb } from '../../database/schema/ledgerStore.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createRefundController() {
  return {
    processRefund: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const refund = req.body?.refund as RefundRecord | undefined;
        if (
          !refund ||
          !refund.paymentId ||
          typeof refund.amount !== 'number' ||
          refund.amount <= 0
        ) {
          res.status(400).json({ error: 'Valid refund payload is required.' });
          return;
        }

        const mode: AppMode = refund.mode === 'blockchain' ? 'sepolia' : 'demo';
        const result = await processRefundInDb(mode, refund);
        if ('error' in result) {
          res.status(result.statusCode).json({ error: result.error });
          return;
        }

        broadcastSync(mode, result.invoiceId);
        res.status(201).json(result.refund);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to process refund.';
        res.status(500).json({ error: message });
      }
    },
  };
}
