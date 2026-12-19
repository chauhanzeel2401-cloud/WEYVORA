/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type {
  AppMode,
  Customer,
  OnChainVerificationOutput,
  PaymentLink,
  PaymentRecord,
} from '../../database/models/ledgerTypes.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  createCustomerInDb,
  createPaymentLinkInDb,
  findPaymentLinkForCheckout,
  findPaymentLinkInMode,
  findTransactionByHashInDb,
  getMerchantProfileForMode,
  getOrCreateUser,
  isTxHashAlreadyUsedInDb,
  recordTransactionInDb,
  resolveMode,
  togglePaymentLinkInDb,
  updateProfileInDb,
} from '../../database/schema/ledgerStore.ts';
import {
  SEPOLIA_CONFIG,
  SUPPORTED_TOKENS,
  validateAndNormalizeAddress,
} from '../config/blockchain.ts';
import { verifySepoliaTransactionOnChain } from '../services/blockchainVerifier.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createPaymentController() {
  return {
    getPaymentLinkById: async (req: Request, res: Response): Promise<void> => {
      try {
        const rawId = decodeURIComponent(req.params.id || '').trim();
        if (!rawId) {
          res.status(400).json({ error: 'Payment Link ID is required.' });
          return;
        }

        const found = await findPaymentLinkForCheckout(rawId);
        if (found) {
          res.json(found);
          return;
        }

        res.status(404).json({ error: `Payment link ${rawId} not found.` });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to fetch payment link.';
        res.status(500).json({ error: message });
      }
    },

    updateProfile: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        const rawUpdates = req.body?.updates || {};
        const updates: Record<string, unknown> = { ...rawUpdates };

        if (updates.settlementAddress !== undefined) {
          const addressCheck = validateAndNormalizeAddress(
            String(updates.settlementAddress),
            'Merchant settlement address',
            { allowZero: false }
          );
          if (!addressCheck.valid) {
            res.status(400).json({ error: addressCheck.error });
            return;
          }
          updates.settlementAddress = addressCheck.address;
        }

        if (
          updates.displayCurrency !== undefined &&
          !['USD', 'EUR', 'GBP', 'CAD'].includes(String(updates.displayCurrency))
        ) {
          res.status(400).json({ error: 'Unsupported display currency.' });
          return;
        }

        if (
          updates.preferredToken !== undefined &&
          !SUPPORTED_TOKENS.some((t) => t.symbol === String(updates.preferredToken))
        ) {
          res.status(400).json({ error: 'Unsupported settlement token.' });
          return;
        }

        const updatedProfile = await updateProfileInDb(mode, updates, req.user!.uid);
        broadcastSync(mode);
        res.json(updatedProfile);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to update merchant profile.';
        res.status(500).json({ error: message });
      }
    },

    createCustomer: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        const customer = req.body?.customer as Customer | undefined;
        if (!customer || !customer.name?.trim() || !customer.email?.trim()) {
          res.status(400).json({ error: 'Customer name and email are required.' });
          return;
        }

        const result = await createCustomerInDb(mode, customer);
        if (result.created) {
          broadcastSync(mode);
          res.status(201).json(result.customer);
          return;
        }
        res.json(result.customer);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to create customer.';
        res.status(500).json({ error: message });
      }
    },

    recordTransaction: async (req: Request, res: Response): Promise<void> => {
      try {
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

        if (await isTxHashAlreadyUsedInDb(record.transactionHash)) {
          const existing = await findTransactionByHashInDb(mode, record.transactionHash);
          if (existing && existing.invoiceId.toLowerCase() === record.invoiceId.toLowerCase()) {
            res.json(existing);
            return;
          }
          res.status(409).json({ error: 'Duplicate transaction hash rejected.' });
          return;
        }

        const targetLink = record.invoiceId
          ? await findPaymentLinkInMode(mode, record.invoiceId)
          : null;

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
        const profile = await getMerchantProfileForMode(mode);
        let authoritativeRecipient = profile.settlementAddress;

        let verification: OnChainVerificationOutput | null = null;
        if (mode === 'sepolia' || record.mode === 'blockchain') {
          const recipientCheck = validateAndNormalizeAddress(
            authoritativeRecipient,
            'Merchant settlement address',
            { allowZero: false }
          );
          if (!recipientCheck.valid) {
            res.status(400).json({
              error: `${recipientCheck.error} Please update your vault address in Business Settings.`,
            });
            return;
          }
          authoritativeRecipient = recipientCheck.address;

          const tokenCheck = validateAndNormalizeAddress(
            tokenConfig.contractAddress,
            'Token contract address',
            { allowZero: Boolean(tokenConfig.isNative) }
          );
          if (!tokenCheck.valid) {
            res.status(400).json({ error: tokenCheck.error });
            return;
          }

          verification = await verifySepoliaTransactionOnChain({
            transactionHash: record.transactionHash,
            expectedRecipient: authoritativeRecipient,
            expectedAmount: record.amount,
            expectedTokenAddress: tokenCheck.address,
            expectedDecimals: tokenConfig.decimals,
          });

          if (!verification.verified) {
            res.status(400).json({
              error: verification.reason || 'On-chain transaction verification failed.',
            });
            return;
          }
        }

        const payerCheck = validateAndNormalizeAddress(record.payerAddress, 'Payer address', {
          allowZero: false,
        });

        const sanitizedTx: PaymentRecord = {
          ...record,
          id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
          tokenAddress: tokenConfig.contractAddress,
          payerAddress: payerCheck.valid ? payerCheck.address : record.payerAddress,
          recipientAddress: authoritativeRecipient,
          chainId: SEPOLIA_CONFIG.chainId,
          status: 'confirmed',
          submittedAt: new Date().toISOString(),
          confirmedAt: verification?.timestamp || record.confirmedAt || new Date().toISOString(),
          blockNumber: verification?.blockNumber ?? record.blockNumber,
          refundedAmount: 0,
        };

        await recordTransactionInDb({ mode, transaction: sanitizedTx, targetLink });
        broadcastSync(mode, sanitizedTx.invoiceId);
        res.status(201).json(sanitizedTx);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to record transaction.';
        res.status(500).json({ error: message });
      }
    },

    createPaymentLink: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        const link = req.body?.paymentLink as PaymentLink | undefined;
        if (!link || !link.title?.trim()) {
          res.status(400).json({ error: 'Valid payment link payload is required.' });
          return;
        }

        const savedLink = await createPaymentLinkInDb(mode, link);
        broadcastSync(mode);
        res.status(201).json(savedLink);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to create payment link.';
        res.status(500).json({ error: message });
      }
    },

    togglePaymentLink: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        const id = decodeURIComponent(req.params.id || '').trim();
        const updated = await togglePaymentLinkInDb(mode, id);
        if (!updated) {
          res.status(404).json({ error: 'Payment link not found.' });
          return;
        }
        broadcastSync(mode);
        res.json(updated);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to toggle payment link.';
        res.status(500).json({ error: message });
      }
    },
  };
}
