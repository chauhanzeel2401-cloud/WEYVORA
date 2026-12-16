/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import { ethers } from 'ethers';
import type {
  AppMode,
  BusinessProfile,
  Customer,
  Invoice,
  InvoiceStatus,
  OnChainVerificationOutput,
  PaymentRecord,
  SupportedTokenSymbol,
  WeyvoraDb,
} from '../../database/models/ledgerTypes.ts';
import {
  addNotificationToBucket,
  adjustCustomerStatsInBucket,
  allocateUniqueInvoiceId,
  resolveMode,
  saveDb,
} from '../../database/schema/ledgerStore.ts';
import { SEPOLIA_CONFIG, SUPPORTED_TOKENS } from '../config/blockchain.ts';
import {
  isTxHashAlreadyUsed,
  verifySepoliaTransactionOnChain,
} from '../services/blockchainVerifier.ts';
import { broadcastSync } from '../services/sseService.ts';

export function createInvoiceController(db: WeyvoraDb) {
  return {
    getInvoiceById: (req: Request, res: Response): void => {
      const rawId = decodeURIComponent(req.params.id || '').trim();
      if (!rawId) {
        res.status(400).json({ error: 'Invoice ID is required.' });
        return;
      }

      const requestedMode = req.query.mode ? resolveMode(req.query.mode) : undefined;
      const searchOrder: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];

      for (const mode of searchOrder) {
        const bucket = db[mode];
        const invoice = bucket.invoices.find(
          (inv) => inv.id.toLowerCase() === rawId.toLowerCase()
        );
        if (invoice) {
          const publicProfile: BusinessProfile = {
            ...bucket.profile,
            name: invoice.merchantName || bucket.profile.name,
            settlementAddress: invoice.recipientAddress || bucket.profile.settlementAddress,
          };
          res.json({
            invoice,
            merchantProfile: publicProfile,
            mode,
          });
          return;
        }
      }

      console.warn(
        `[WEYVORA LEDGER] Invoice lookup miss for "${rawId}" (sepolia=${db.sepolia.invoices.length}, demo=${db.demo.invoices.length})`
      );
      res.status(404).json({ error: `Invoice ${rawId} not found.` });
    },

    createInvoice: (req: Request, res: Response): void => {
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

      const bucket = db[mode];

      let customerRecord = bucket.customers.find(
        (c) =>
          (rawInvoice.customerId && c.id === rawInvoice.customerId) ||
          c.email.toLowerCase() === rawInvoice.customerEmail!.trim().toLowerCase()
      );

      if (!customerRecord) {
        customerRecord = {
          id:
            rawCustomer?.id ||
            rawInvoice.customerId ||
            `cust-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
          name: rawCustomer?.name?.trim() || rawInvoice.customerName.trim(),
          email: rawCustomer?.email?.trim() || rawInvoice.customerEmail.trim(),
          company: rawCustomer?.company?.trim(),
          totalInvoiced: 0,
          totalPaid: 0,
          outstanding: 0,
          invoiceCount: 0,
          createdAt: new Date().toISOString(),
        };
        bucket.customers.unshift(customerRecord);
      }

      const uniqueId = allocateUniqueInvoiceId(db, mode, rawInvoice.id);
      const lineItems = Array.isArray(rawInvoice.lineItems) ? rawInvoice.lineItems : [];

      const authoritativeInvoice: Invoice = {
        id: uniqueId,
        businessId: bucket.profile.id,
        merchantName: bucket.profile.name,
        recipientAddress: bucket.profile.settlementAddress,
        customerId: customerRecord.id,
        customerName: customerRecord.name,
        customerEmail: customerRecord.email,
        description: rawInvoice.description.trim(),
        amount: Number(rawInvoice.amount),
        tokenSymbol: tokenConfig.symbol as SupportedTokenSymbol,
        tokenAddress: tokenConfig.contractAddress,
        chainId: SEPOLIA_CONFIG.chainId,
        network: mode === 'sepolia' ? 'Ethereum Sepolia' : 'Demo Simulation',
        status: 'unpaid',
        lineItems,
        notes: rawInvoice.notes?.trim() || undefined,
        dueDate: rawInvoice.dueDate || new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
        paymentMode: mode === 'sepolia' ? 'blockchain' : 'demo',
      };

      bucket.invoices.unshift(authoritativeInvoice);
      adjustCustomerStatsInBucket(bucket, customerRecord.id, authoritativeInvoice.amount, 0);
      addNotificationToBucket(bucket, {
        title: 'Invoice Created',
        message: `Invoice ${authoritativeInvoice.id} for ${authoritativeInvoice.amount} ${authoritativeInvoice.tokenSymbol} created for ${authoritativeInvoice.customerName}.`,
        type: 'invoice',
      });

      saveDb(db);
      broadcastSync(mode, authoritativeInvoice.id);
      res.status(201).json({
        invoice: authoritativeInvoice,
        customer: customerRecord,
        merchantProfile: bucket.profile,
        mode,
      });
    },

    payInvoice: async (req: Request, res: Response): Promise<void> => {
      const rawId = decodeURIComponent(req.params.id || '').trim();
      const transactionHash = String(req.body?.transactionHash || '').trim();
      const payerAddress = String(req.body?.payerAddress || '').trim();
      const requestedExecutionMode = req.body?.executionMode === 'demo' ? 'demo' : 'blockchain';

      if (!rawId) {
        res.status(400).json({ error: 'Invoice ID is required.' });
        return;
      }

      let foundMode: AppMode | null = null;
      let targetInvoice: Invoice | undefined;
      for (const mode of ['sepolia', 'demo'] as AppMode[]) {
        const match = db[mode].invoices.find((inv) => inv.id.toLowerCase() === rawId.toLowerCase());
        if (match) {
          foundMode = mode;
          targetInvoice = match;
          break;
        }
      }

      if (!foundMode || !targetInvoice) {
        res.status(404).json({ error: `Invoice ${rawId} not found.` });
        return;
      }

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

      if (isTxHashAlreadyUsed(db, transactionHash)) {
        res.status(409).json({
          error: 'Duplicate transaction detected: this transaction hash has already settled an invoice.',
        });
        return;
      }

      const bucket = db[foundMode];
      const tokenConfig =
        SUPPORTED_TOKENS.find((t) => t.symbol === targetInvoice!.tokenSymbol) || SUPPORTED_TOKENS[0];
      const expectedRecipient = targetInvoice.recipientAddress || bucket.profile.settlementAddress;
      const expectedTokenAddress = targetInvoice.tokenAddress || tokenConfig.contractAddress;

      let verification: OnChainVerificationOutput;
      if (targetInvoice.paymentMode === 'blockchain' || foundMode === 'sepolia') {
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

      const confirmedAt = verification.timestamp || new Date().toISOString();
      const newTx: PaymentRecord = {
        id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
        invoiceId: targetInvoice.id,
        customerName: targetInvoice.customerName,
        amount: targetInvoice.amount,
        tokenSymbol: targetInvoice.tokenSymbol,
        tokenAddress: expectedTokenAddress,
        payerAddress: ethers.isAddress(payerAddress)
          ? payerAddress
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

      bucket.transactions.unshift(newTx);
      targetInvoice.status = 'paid';
      targetInvoice.paymentHash = transactionHash;
      targetInvoice.paidAt = confirmedAt;
      adjustCustomerStatsInBucket(bucket, targetInvoice.customerId, 0, targetInvoice.amount);

      addNotificationToBucket(bucket, {
        title: 'Payment Settled',
        message: `${targetInvoice.amount} ${targetInvoice.tokenSymbol} verified for ${targetInvoice.id}.`,
        type: 'payment',
      });

      saveDb(db);
      broadcastSync(foundMode, targetInvoice.id);
      res.status(200).json({
        ok: true,
        invoice: targetInvoice,
        transaction: newTx,
        verification,
        mode: foundMode,
      });
    },

    updateInvoiceStatus: (req: Request, res: Response): void => {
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

      const modes: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];
      for (const mode of modes) {
        const bucket = db[mode];
        const current = bucket.invoices.find(
          (inv) => inv.id.toLowerCase() === rawId.toLowerCase()
        );
        if (current) {
          if (requestedBusinessId && current.businessId !== requestedBusinessId) {
            res.status(403).json({ error: 'Unauthorized invoice modification.' });
            return;
          }
          if (current.status === 'paid') {
            res.status(409).json({ error: 'Paid invoices are immutable and cannot be modified.' });
            return;
          }
          const previousStatus = current.status;
          current.status = status;

          if (status === 'cancelled' && previousStatus !== 'cancelled') {
            adjustCustomerStatsInBucket(bucket, current.customerId, -current.amount, 0);
          }

          saveDb(db);
          broadcastSync(mode, current.id);
          res.json({ ok: true, invoice: current, mode });
          return;
        }
      }

      res.status(404).json({ error: `Invoice ${rawId} not found.` });
    },
  };
}
