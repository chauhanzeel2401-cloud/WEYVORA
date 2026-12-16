/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import { ethers } from 'ethers';
import type {
  AppMode,
  Customer,
  OnChainVerificationOutput,
  PaymentLink,
  PaymentRecord,
  WeyvoraDb,
} from '../../database/models/ledgerTypes.ts';
import {
  addNotificationToBucket,
  allocateUniquePaymentLinkId,
  resolveMode,
  saveDb,
} from '../../database/schema/ledgerStore.ts';
import { SEPOLIA_CONFIG, SUPPORTED_TOKENS } from '../config/blockchain.ts';
import {
  isTxHashAlreadyUsed,
  verifySepoliaTransactionOnChain,
} from '../services/blockchainVerifier.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createPaymentController(db: WeyvoraDb) {
  return {
    getPaymentLinkById: (req: Request, res: Response): void => {
      const rawId = decodeURIComponent(req.params.id || '').trim();
      if (!rawId) {
        res.status(400).json({ error: 'Payment Link ID is required.' });
        return;
      }

      const searchOrder: AppMode[] = ['sepolia', 'demo'];
      for (const mode of searchOrder) {
        const bucket = db[mode];
        const paymentLink = bucket.paymentLinks.find(
          (p) => p.id.toLowerCase() === rawId.toLowerCase()
        );
        if (paymentLink) {
          res.json({
            paymentLink,
            merchantProfile: bucket.profile,
            mode,
          });
          return;
        }
      }

      res.status(404).json({ error: `Payment link ${rawId} not found.` });
    },

    updateProfile: (req: Request, res: Response): void => {
      const mode = resolveMode(req.body?.mode);
      const updates = req.body?.updates || {};
      const bucket = db[mode];

      if (
        updates.settlementAddress !== undefined &&
        !ethers.isAddress(String(updates.settlementAddress))
      ) {
        res.status(400).json({ error: 'Invalid Ethereum settlement address.' });
        return;
      }

      bucket.profile = { ...bucket.profile, ...updates, id: bucket.profile.id };
      saveDb(db);
      broadcastSync(mode);
      res.json(bucket.profile);
    },

    createCustomer: (req: Request, res: Response): void => {
      const mode = resolveMode(req.body?.mode);
      const customer = req.body?.customer as Customer | undefined;
      if (!customer || !customer.name?.trim() || !customer.email?.trim()) {
        res.status(400).json({ error: 'Customer name and email are required.' });
        return;
      }

      const bucket = db[mode];
      const existing = bucket.customers.find(
        (c) =>
          (customer.id && c.id === customer.id) ||
          c.email.toLowerCase() === customer.email.trim().toLowerCase()
      );
      if (existing) {
        res.json(existing);
        return;
      }

      const savedCustomer: Customer = {
        id: customer.id || `cust-${Date.now().toString().slice(-5)}`,
        name: customer.name.trim(),
        email: customer.email.trim(),
        company: customer.company?.trim(),
        totalInvoiced: 0,
        totalPaid: 0,
        outstanding: 0,
        invoiceCount: 0,
        createdAt: customer.createdAt || new Date().toISOString(),
      };

      bucket.customers.unshift(savedCustomer);
      saveDb(db);
      broadcastSync(mode);
      res.status(201).json(savedCustomer);
    },

    recordTransaction: async (req: Request, res: Response): Promise<void> => {
      const record = req.body?.transaction as PaymentRecord | undefined;
      const explicitMode = req.body?.mode as AppMode | undefined;
      if (
        !record ||
        !record.transactionHash ||
        typeof record.amount !== 'number' ||
        record.amount <= 0
      ) {
        res.status(400).json({ error: 'Valid transaction payload is required.' });
        return;
      }

      const mode: AppMode = record.mode === 'blockchain' ? 'sepolia' : explicitMode || 'demo';
      const bucket = db[mode];

      if (isTxHashAlreadyUsed(db, record.transactionHash)) {
        const existing = bucket.transactions.find(
          (tx) => tx.transactionHash.toLowerCase() === record.transactionHash.toLowerCase()
        );
        if (existing && existing.invoiceId.toLowerCase() === record.invoiceId.toLowerCase()) {
          res.json(existing);
          return;
        }
        res.status(409).json({ error: 'Duplicate transaction hash rejected.' });
        return;
      }

      const targetLink = bucket.paymentLinks.find(
        (lnk) => lnk.id.toLowerCase() === (record.invoiceId || '').toLowerCase()
      );

      if (targetLink) {
        if (!targetLink.isActive) {
          res.status(400).json({ error: 'Payment link is inactive.' });
          return;
        }
        if (!targetLink.allowCustomAmount && Number(record.amount) !== Number(targetLink.amount)) {
          res.status(400).json({
            error: 'Submitted amount does not match fixed payment link amount.',
          });
          return;
        }
        if (record.tokenSymbol !== targetLink.tokenSymbol) {
          res.status(400).json({ error: 'Submitted token does not match payment link currency.' });
          return;
        }
      }

      const tokenConfig =
        SUPPORTED_TOKENS.find((t) => t.symbol === record.tokenSymbol) || SUPPORTED_TOKENS[0];
      const authoritativeRecipient = bucket.profile.settlementAddress;

      let verification: OnChainVerificationOutput | null = null;
      if (mode === 'sepolia' || record.mode === 'blockchain') {
        verification = await verifySepoliaTransactionOnChain({
          transactionHash: record.transactionHash,
          expectedRecipient: authoritativeRecipient,
          expectedAmount: record.amount,
          expectedTokenAddress: tokenConfig.contractAddress,
          expectedDecimals: tokenConfig.decimals,
        });

        if (!verification.verified) {
          res.status(400).json({
            error: verification.reason || 'On-chain transaction verification failed.',
          });
          return;
        }
      }

      const sanitizedTx: PaymentRecord = {
        ...record,
        id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
        tokenAddress: tokenConfig.contractAddress,
        recipientAddress: authoritativeRecipient,
        chainId: SEPOLIA_CONFIG.chainId,
        status: 'confirmed',
        submittedAt: new Date().toISOString(),
        confirmedAt: verification?.timestamp || record.confirmedAt || new Date().toISOString(),
        blockNumber: verification?.blockNumber ?? record.blockNumber,
        refundedAmount: 0,
      };

      bucket.transactions.unshift(sanitizedTx);

      if (targetLink) {
        targetLink.timesUsed += 1;
        targetLink.totalCollected += sanitizedTx.amount;
      }

      addNotificationToBucket(bucket, {
        title: 'Payment Settled',
        message: `${sanitizedTx.amount} ${sanitizedTx.tokenSymbol} received from ${sanitizedTx.customerName || 'Customer'}.`,
        type: 'payment',
      });

      saveDb(db);
      broadcastSync(mode, sanitizedTx.invoiceId);
      res.status(201).json(sanitizedTx);
    },

    createPaymentLink: (req: Request, res: Response): void => {
      const mode = resolveMode(req.body?.mode);
      const link = req.body?.paymentLink as PaymentLink | undefined;
      if (!link || !link.title?.trim()) {
        res.status(400).json({ error: 'Valid payment link payload is required.' });
        return;
      }

      const bucket = db[mode];
      const savedLink: PaymentLink = {
        ...link,
        id: allocateUniquePaymentLinkId(db, mode, link.id),
        timesUsed: 0,
        totalCollected: 0,
        createdAt: new Date().toISOString(),
      };

      bucket.paymentLinks.unshift(savedLink);
      saveDb(db);
      broadcastSync(mode);
      res.status(201).json(savedLink);
    },

    togglePaymentLink: (req: Request, res: Response): void => {
      const mode = resolveMode(req.body?.mode);
      const id = decodeURIComponent(req.params.id || '').trim();
      const bucket = db[mode];
      const link = bucket.paymentLinks.find((l) => l.id.toLowerCase() === id.toLowerCase());
      if (!link) {
        res.status(404).json({ error: 'Payment link not found.' });
        return;
      }
      link.isActive = !link.isActive;
      saveDb(db);
      broadcastSync(mode);
      res.json(link);
    },
  };
}
