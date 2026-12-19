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
  getMerchantProfileForMode,
  getOrCreateUser,
  isTxHashAlreadyUsedInDb,
  resolveMode,
  settleInvoiceInDb,
  updateInvoiceStatusInDb,
} from '../../database/schema/ledgerStore.ts';
import {
  SEPOLIA_CONFIG,
  validateAndNormalizeAddress,
} from '../config/blockchain.ts';
import {
  findRegistryTokenByAddress,
  findRegistryTokenById,
  getNetworkByChainId,
  resolveDefaultTokenForSymbol,
  type RegistryToken,
} from '../config/tokenRegistry.ts';
import { verifyEvmTransactionOnChain } from '../services/blockchainVerifier.ts';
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

        const profile = await getMerchantProfileForMode(mode);
        const customTokens = (profile.customTokens || []) as RegistryToken[];
        const requestedChainId =
          typeof rawInvoice.chainId === 'number' && Number.isInteger(rawInvoice.chainId)
            ? rawInvoice.chainId
            : profile.defaultChainId || SEPOLIA_CONFIG.chainId;

        const targetNetwork = getNetworkByChainId(requestedChainId);
        if (!targetNetwork) {
          res.status(400).json({
            error: `Unsupported blockchain network (Chain ID ${requestedChainId}).`,
          });
          return;
        }

        // Strict token resolution: prefer explicit tokenId or (chainId, tokenAddress),
        // then fall back to default for symbol on that exact chain.
        let resolvedToken: RegistryToken | null = null;
        if (rawInvoice.tokenId) {
          resolvedToken = findRegistryTokenById(rawInvoice.tokenId, customTokens);
          if (resolvedToken && resolvedToken.chainId !== targetNetwork.chainId) {
            res.status(400).json({
              error: `Selected token ${resolvedToken.displayName} does not belong to ${targetNetwork.name}.`,
            });
            return;
          }
        }
        if (!resolvedToken && rawInvoice.tokenAddress) {
          resolvedToken = findRegistryTokenByAddress(
            targetNetwork.chainId,
            rawInvoice.tokenAddress,
            customTokens
          );
          if (!resolvedToken) {
            res.status(400).json({
              error: `Token contract ${rawInvoice.tokenAddress} is not verified on ${targetNetwork.name}. Add and verify it in Business Settings first.`,
            });
            return;
          }
        }
        if (!resolvedToken && rawInvoice.tokenSymbol) {
          resolvedToken = resolveDefaultTokenForSymbol(
            targetNetwork.chainId,
            rawInvoice.tokenSymbol,
            profile.acceptedTokenIds,
            customTokens
          );
        }

        if (!resolvedToken || !resolvedToken.paymentSupported) {
          res.status(400).json({
            error: 'Unsupported or unverified settlement token for the selected network.',
          });
          return;
        }

        if (mode === 'sepolia') {
          const vaultCheck = validateAndNormalizeAddress(
            profile.settlementAddress,
            'Merchant settlement address',
            { allowZero: false }
          );
          if (!vaultCheck.valid) {
            res.status(400).json({
              error: `${vaultCheck.error} Please update your vault address in Business Settings before creating live invoices.`,
            });
            return;
          }
        }

        // Validate optional extra accepted token IDs (must belong to the same chain and be verified)
        const acceptedTokenIds = new Set<string>([resolvedToken.id]);
        if (Array.isArray(rawInvoice.acceptedTokenIds)) {
          for (const candidateId of rawInvoice.acceptedTokenIds) {
            const candidate = findRegistryTokenById(String(candidateId), customTokens);
            if (candidate && candidate.chainId === targetNetwork.chainId && candidate.paymentSupported) {
              acceptedTokenIds.add(candidate.id);
            }
          }
        }

        const result = await createInvoiceInDb({
          mode,
          rawInvoice,
          rawCustomer,
          tokenSymbol: resolvedToken.symbol as SupportedTokenSymbol,
          tokenAddress: resolvedToken.contractAddress,
          tokenId: resolvedToken.id,
          tokenDecimals: resolvedToken.decimals,
          tokenVerificationStatus: resolvedToken.verificationStatus,
          acceptedTokenIds: Array.from(acceptedTokenIds),
          networkName: targetNetwork.name,
          chainId: targetNetwork.chainId,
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

        const customTokens = (merchantProfile.customTokens || []) as RegistryToken[];
        const expectedChainId = targetInvoice.chainId || SEPOLIA_CONFIG.chainId;
        const primaryToken = findRegistryTokenByAddress(
          expectedChainId,
          targetInvoice.tokenAddress,
          customTokens
        );
        const primaryTokenId =
          targetInvoice.tokenId ||
          primaryToken?.id ||
          `custom:${expectedChainId}:${targetInvoice.tokenAddress.toLowerCase()}`;

        const acceptedIdSet = new Set<string>(
          (targetInvoice.acceptedTokenIds && targetInvoice.acceptedTokenIds.length > 0
            ? targetInvoice.acceptedTokenIds
            : [primaryTokenId]
          ).map((id) => id.toLowerCase())
        );
        acceptedIdSet.add(primaryTokenId.toLowerCase());

        // Optional selected payment token if customer pays with an explicitly accepted alternative token
        const selectedTokenId =
          typeof req.body?.selectedTokenId === 'string'
            ? req.body.selectedTokenId.trim()
            : undefined;
        const selectedTokenAddress =
          typeof req.body?.selectedTokenAddress === 'string'
            ? req.body.selectedTokenAddress.trim()
            : undefined;

        let paymentTokenSymbol = targetInvoice.tokenSymbol;
        let paymentTokenAddress = targetInvoice.tokenAddress;
        let paymentTokenDecimals =
          typeof targetInvoice.tokenDecimals === 'number'
            ? targetInvoice.tokenDecimals
            : primaryToken?.decimals ?? 6;

        if (selectedTokenId || selectedTokenAddress) {
          const matchedToken = selectedTokenId
            ? findRegistryTokenById(selectedTokenId, customTokens)
            : findRegistryTokenByAddress(expectedChainId, selectedTokenAddress, customTokens);

          if (!matchedToken || matchedToken.chainId !== expectedChainId) {
            res.status(400).json({
              error: 'Selected payment token is not valid on this invoice network.',
            });
            return;
          }
          if (!acceptedIdSet.has(matchedToken.id.toLowerCase())) {
            res.status(403).json({
              error: `Token ${matchedToken.displayName} (${matchedToken.contractAddress}) is not accepted for invoice ${targetInvoice.id}.`,
            });
            return;
          }
          paymentTokenSymbol = matchedToken.symbol as SupportedTokenSymbol;
          paymentTokenAddress = matchedToken.contractAddress;
          paymentTokenDecimals = matchedToken.decimals;
        }

        const rawExpectedRecipient =
          targetInvoice.recipientAddress || merchantProfile.settlementAddress;

        let expectedRecipient = rawExpectedRecipient;
        let expectedTokenAddress = paymentTokenAddress;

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
            paymentTokenAddress,
            'Token contract address',
            { allowZero: paymentTokenAddress.toLowerCase() === '0x0000000000000000000000000000000000000000' }
          );
          if (!tokenCheck.valid) {
            res.status(400).json({ error: tokenCheck.error });
            return;
          }
          expectedTokenAddress = tokenCheck.address;

          verification = await verifyEvmTransactionOnChain({
            transactionHash,
            expectedChainId,
            expectedRecipient,
            expectedAmount: targetInvoice.amount,
            expectedTokenAddress,
            expectedDecimals: paymentTokenDecimals,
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
          tokenSymbol: paymentTokenSymbol,
          tokenAddress: expectedTokenAddress,
          payerAddress: payerCheck.valid
            ? payerCheck.address
            : '0x38F1C4E280A19F8803E746C422894E412F0B9A10',
          recipientAddress: expectedRecipient,
          chainId: expectedChainId,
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
