/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type {
  Customer,
  Invoice,
  InvoiceStatus,
  OnChainVerificationOutput,
  PaymentRecord,
  SupportedTokenSymbol,
} from '../../database/models/ledgerTypes.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  createInvoiceInDb,
  findInvoiceForCheckout,
  getOrCreateUser,
  isTxHashAlreadyUsedInDb,
  resolveMode,
  settleInvoiceInDb,
  updateInvoiceStatusInDb,
} from '../../database/schema/ledgerStore.ts';
import {
  SEPOLIA_CONFIG,
  SUPPORTED_TOKENS,
  validateAndNormalizeAddress,
} from '../config/blockchain.ts';
import { verifySepoliaTransactionOnChain } from '../services/blockchainVerifier.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createInvoiceController() {
  return {
    getInvoiceById: async (req: Request, res: Response): Promise<void> => {
      try {
        const rawId = decodeURIComponent(req.params.id || '').trim();
        if (!rawId) {
          res.status(400).json({ error: 'Invoice ID is required.' });
          return;
        }

        const requestedMode = req.query.mode ? resolveMode(req.query.mode) : undefined;
        const found = await findInvoiceForCheckout(rawId, requestedMode);
        if (found) {
          res.json(found);
          return;
        }

        console.warn(`[WEYVORA LEDGER] Invoice lookup miss for "${rawId}"`);
        res.status(404).json({ error: `Invoice ${rawId} not found.` });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to retrieve invoice.';
        res.status(500).json({ error: message });
      }
    },

    createInvoice: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const mode = resolveMode(req.body?.mode);
        const rawInvoice = req.body?.invoice as Partial<Invoice> | undefined;
        const rawCustomer = req.body?.customer as Partial<Customer> | undefined;

        if (
          !rawInvoice ||
          !rawInvoice.customerName?.trim() ||
          !rawInvoice.customerEmail?.trim() ||
          !rawInvoice.description?.trim() ||
          typeof rawInvoice.amount !== 'number' ||
          !Number.isFinite(rawInvoice.amount) ||
          rawInvoice.amount <= 0
        ) {
          res.status(400).json({
            error: 'Valid customer name, email, description, and positive amount are required.',
          });
          return;
        }

        const tokenConfig = SUPPORTED_TOKENS.find((t) => t.symbol === rawInvoice.tokenSymbol);
        if (!tokenConfig) {
          res.status(400).json({ error: 'Unsupported settlement currency.' });
          return;
        }

        const result = await createInvoiceInDb({
          mode,
          rawInvoice,
          rawCustomer,
          tokenSymbol: tokenConfig.symbol as SupportedTokenSymbol,
          tokenAddress: tokenConfig.contractAddress,
          chainId: SEPOLIA_CONFIG.chainId,
        });

        broadcastSync(mode, result.invoice.id);
        res.status(201).json(result);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to create invoice.';
        res.status(500).json({ error: message });
      }
    },

    payInvoice: async (req: Request, res: Response): Promise<void> => {
      try {
        const rawId = decodeURIComponent(req.params.id || '').trim();
        const transactionHash = String(req.body?.transactionHash || '').trim();
        const payerAddress = String(req.body?.payerAddress || '').trim();
        const requestedExecutionMode = req.body?.executionMode === 'demo' ? 'demo' : 'blockchain';

        if (!rawId) {
          res.status(400).json({ error: 'Invoice ID is required.' });
          return;
        }

        const found = await findInvoiceForCheckout(rawId);
        if (!found) {
          res.status(404).json({ error: `Invoice ${rawId} not found.` });
          return;
        }

        const { invoice: targetInvoice, merchantProfile, mode: foundMode } = found;

        if (targetInvoice.status === 'paid') {
          res.status(409).json({
            error: `Invoice ${targetInvoice.id} has already been paid.`,
            invoice: targetInvoice,
          });
          return;
        }

        if (targetInvoice.status === 'cancelled') {
          res.status(400).json({ error: `Invoice ${targetInvoice.id} has been cancelled.` });
          return;
        }

        if (
          (targetInvoice.paymentMode === 'blockchain' || foundMode === 'sepolia') &&
          requestedExecutionMode === 'demo'
        ) {
          res.status(403).json({
            error: 'Simulated payments cannot settle live Ethereum Sepolia invoices.',
          });
          return;
        }

        if (!/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
          res.status(400).json({ error: 'Valid 0x transaction hash is required.' });
          return;
        }

        if (await isTxHashAlreadyUsedInDb(transactionHash)) {
          res.status(409).json({
            error:
              'Duplicate transaction detected: this transaction hash has already settled an invoice.',
          });
          return;
        }

        const tokenConfig =
          SUPPORTED_TOKENS.find((t) => t.symbol === targetInvoice.tokenSymbol) ||
          SUPPORTED_TOKENS[0];
        const rawExpectedRecipient =
          targetInvoice.recipientAddress || merchantProfile.settlementAddress;
        const rawExpectedTokenAddress = targetInvoice.tokenAddress || tokenConfig.contractAddress;

        let expectedRecipient = rawExpectedRecipient;
        let expectedTokenAddress = rawExpectedTokenAddress;

        let verification: OnChainVerificationOutput;
        if (targetInvoice.paymentMode === 'blockchain' || foundMode === 'sepolia') {
          const recipientCheck = validateAndNormalizeAddress(
            rawExpectedRecipient,
            'Merchant settlement address',
            { allowZero: false }
          );
          if (!recipientCheck.valid) {
            res.status(400).json({
              error: `${recipientCheck.error} Please update the merchant vault address in Business Settings.`,
            });
            return;
          }
          expectedRecipient = recipientCheck.address;

          const tokenCheck = validateAndNormalizeAddress(
            rawExpectedTokenAddress,
            'Token contract address',
            { allowZero: Boolean(tokenConfig.isNative) }
          );
          if (!tokenCheck.valid) {
            res.status(400).json({ error: tokenCheck.error });
            return;
          }
          expectedTokenAddress = tokenCheck.address;

          verification = await verifySepoliaTransactionOnChain({
            transactionHash,
            expectedRecipient,
            expectedAmount: targetInvoice.amount,
            expectedTokenAddress,
            expectedDecimals: tokenConfig.decimals,
          });

          if (!verification.verified) {
            res.status(400).json({
              error: verification.reason || 'On-chain transaction verification failed.',
              verification,
            });
            return;
          }
        } else {
          verification = {
            verified: true,
            status: 'verified',
            blockNumber: 6830192 + Math.floor(Math.random() * 50),
            confirmations: 12,
            timestamp: new Date().toISOString(),
          };
        }

        const payerCheck = validateAndNormalizeAddress(payerAddress, 'Payer address', {
          allowZero: false,
        });
        const confirmedAt = verification.timestamp || new Date().toISOString();
        const newTx: PaymentRecord = {
          id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
          invoiceId: targetInvoice.id,
          customerName: targetInvoice.customerName,
          amount: targetInvoice.amount,
          tokenSymbol: targetInvoice.tokenSymbol,
          tokenAddress: expectedTokenAddress,
          payerAddress: payerCheck.valid
            ? payerCheck.address
            : '0x38F1C4E280A19F8803E746C422894E412F0B9A10',
          recipientAddress: expectedRecipient,
          chainId: targetInvoice.chainId || SEPOLIA_CONFIG.chainId,
          transactionHash,
          status: 'confirmed',
          mode: targetInvoice.paymentMode,
          submittedAt: confirmedAt,
          confirmedAt,
          blockNumber: verification.blockNumber,
          refundedAmount: 0,
        };

        const settled = await settleInvoiceInDb({
          mode: foundMode,
          invoice: targetInvoice,
          transaction: newTx,
        });

        broadcastSync(foundMode, targetInvoice.id);
        res.status(200).json({
          ok: true,
          invoice: settled.invoice,
          transaction: settled.transaction,
          verification,
          mode: foundMode,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to settle invoice.';
        res.status(500).json({ error: message });
      }
    },

    updateInvoiceStatus: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const rawId = decodeURIComponent(req.params.id || '').trim();
        const status = req.body?.status as InvoiceStatus | undefined;
        const requestedBusinessId = req.body?.businessId as string | undefined;
        const requestedMode = req.body?.mode ? resolveMode(req.body.mode) : undefined;

        if (!rawId || !status) {
          res.status(400).json({ error: 'Invoice ID and status are required.' });
          return;
        }

        if (status === 'paid') {
          res.status(403).json({
            error:
              'Invoices cannot be marked paid without verified transaction settlement via /api/invoices/:id/pay.',
          });
          return;
        }

        const result = await updateInvoiceStatusInDb({
          rawId,
          status,
          requestedBusinessId,
          requestedMode,
        });

        if ('error' in result) {
          res.status(result.statusCode).json({ error: result.error });
          return;
        }

        broadcastSync(result.mode, result.invoice.id);
        res.json({ ok: true, invoice: result.invoice, mode: result.mode });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to update invoice status.';
        res.status(500).json({ error: message });
      }
    },
  };
}
