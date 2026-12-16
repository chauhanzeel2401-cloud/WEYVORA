/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type {
  AppMode,
  RefundRecord,
  WeyvoraDb,
} from '../../database/models/ledgerTypes.ts';
import { addNotificationToBucket, saveDb } from '../../database/schema/ledgerStore.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createRefundController(db: WeyvoraDb) {
  return {
    processRefund: (req: Request, res: Response): void => {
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
      const bucket = db[mode];
      const payment = bucket.transactions.find((t) => t.id === refund.paymentId);
      if (!payment) {
        res.status(404).json({ error: 'Original payment record not found.' });
        return;
      }

      const alreadyRefunded = payment.refundedAmount || 0;
      const remaining = payment.amount - alreadyRefunded;
      if (refund.amount > remaining) {
        res.status(400).json({ error: 'Refund amount exceeds remaining refundable balance.' });
        return;
      }

      payment.refundedAmount = alreadyRefunded + refund.amount;
      bucket.refunds.unshift(refund);
      addNotificationToBucket(bucket, {
        title: 'Refund Executed',
        message: `Refund of ${refund.amount} ${payment.tokenSymbol} processed for ${payment.invoiceId}.`,
        type: 'refund',
      });

      saveDb(db);
      broadcastSync(mode, payment.invoiceId);
      res.status(201).json(refund);
    },
  };
}
