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
  validateAndNormalizeAddress,
} from '../config/blockchain.ts';
import {
  findRegistryTokenByAddress,
  findRegistryTokenById,
  getNetworkByChainId,
  resolveDefaultTokenForSymbol,
  verifyErc20ContractOnChain,
  type RegistryToken,
} from '../config/tokenRegistry.ts';
import { verifyEvmTransactionOnChain } from '../services/blockchainVerifier.ts';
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

        // Validate & re-verify merchant custom tokens on-chain before persisting
        let validatedCustomTokens: RegistryToken[] | undefined = undefined;
        if (updates.customTokens !== undefined) {
          if (!Array.isArray(updates.customTokens)) {
            res.status(400).json({ error: 'customTokens must be an array.' });
            return;
          }
          const verifiedList: RegistryToken[] = [];
          const seen = new Set<string>();
          for (const entry of updates.customTokens as Array<Record<string, unknown>>) {
            const chainId = Number(entry?.chainId);
            const contractAddress = String(entry?.contractAddress || '').trim();
            if (!getNetworkByChainId(chainId)) {
              res.status(400).json({ error: `Unsupported chain ID ${chainId} in customTokens.` });
              return;
            }
            const verified = await verifyErc20ContractOnChain(chainId, contractAddress);
            if (!verified.ok) {
              res.status(400).json({ error: verified.error });
              return;
            }
            const key = `${verified.token.chainId}:${verified.token.contractAddress.toLowerCase()}`;
            if (!verified.alreadyInRegistry && !seen.has(key)) {
              seen.add(key);
              verifiedList.push(verified.token);
            }
          }
          validatedCustomTokens = verifiedList;
          updates.customTokens = verifiedList;
        }

        const existingProfile = await getMerchantProfileForMode(mode);
        const effectiveCustomTokens = (validatedCustomTokens ??
          existingProfile.customTokens ??
          []) as RegistryToken[];

        if (updates.acceptedChainIds !== undefined) {
          if (!Array.isArray(updates.acceptedChainIds) || updates.acceptedChainIds.length === 0) {
            res.status(400).json({ error: 'At least one accepted blockchain network is required.' });
            return;
          }
          const cleanedChains = Array.from(
            new Set(
              updates.acceptedChainIds
                .map((c) => Number(c))
                .filter((c) => Boolean(getNetworkByChainId(c)))
            )
          );
          if (cleanedChains.length === 0) {
            res.status(400).json({ error: 'No valid supported networks specified.' });
            return;
          }
          updates.acceptedChainIds = cleanedChains;
        }

        if (updates.acceptedTokenIds !== undefined) {
          if (!Array.isArray(updates.acceptedTokenIds) || updates.acceptedTokenIds.length === 0) {
            res.status(400).json({ error: 'At least one accepted payment token is required.' });
            return;
          }
          const cleanedTokens: string[] = [];
          for (const rawId of updates.acceptedTokenIds) {
            const match = findRegistryTokenById(String(rawId), effectiveCustomTokens);
            if (!match) {
              res.status(400).json({
                error: `Token identifier "${String(rawId)}" is not in the verified registry.`,
              });
              return;
            }
            if (!cleanedTokens.includes(match.id)) {
              cleanedTokens.push(match.id);
            }
          }
          updates.acceptedTokenIds = cleanedTokens;
        }

        if (updates.defaultChainId !== undefined) {
          const cid = Number(updates.defaultChainId);
          if (!getNetworkByChainId(cid)) {
            res.status(400).json({ error: `Unsupported default chain ID ${cid}.` });
            return;
          }
          updates.defaultChainId = cid;
        }

        if (updates.defaultTokenId !== undefined) {
          const match = findRegistryTokenById(
            String(updates.defaultTokenId),
            effectiveCustomTokens
          );
          if (!match) {
            res.status(400).json({ error: 'Default settlement token must be a verified token.' });
            return;
          }
          updates.defaultTokenId = match.id;
          updates.preferredToken = match.symbol;
          updates.defaultChainId = match.chainId;
        } else if (updates.preferredToken !== undefined) {
          const targetChain =
            (updates.defaultChainId as number | undefined) ||
            existingProfile.defaultChainId ||
            SEPOLIA_CONFIG.chainId;
          const match = resolveDefaultTokenForSymbol(
            targetChain,
            String(updates.preferredToken),
            (updates.acceptedTokenIds as string[] | undefined) || existingProfile.acceptedTokenIds,
            effectiveCustomTokens
          );
          if (!match) {
            res.status(400).json({ error: 'Unsupported settlement token.' });
            return;
          }
          updates.preferredToken = match.symbol;
          updates.defaultTokenId = match.id;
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

        const profile = await getMerchantProfileForMode(mode);
        const customTokens = (profile.customTokens || []) as RegistryToken[];
        const targetChainId =
          typeof record.chainId === 'number' && getNetworkByChainId(record.chainId)
            ? record.chainId
            : profile.defaultChainId || SEPOLIA_CONFIG.chainId;

        const tokenConfig =
          (record.tokenAddress
            ? findRegistryTokenByAddress(targetChainId, record.tokenAddress, customTokens)
            : null) ||
          resolveDefaultTokenForSymbol(
            targetChainId,
            record.tokenSymbol,
            profile.acceptedTokenIds,
            customTokens
          );

        if (!tokenConfig) {
          res.status(400).json({
            error: `Token ${record.tokenSymbol} (${record.tokenAddress || 'unknown'}) is not verified on chain ID ${targetChainId}.`,
          });
          return;
        }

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
            { allowZero: tokenConfig.tokenType === 'native' }
          );
          if (!tokenCheck.valid) {
            res.status(400).json({ error: tokenCheck.error });
            return;
          }

          verification = await verifyEvmTransactionOnChain({
            transactionHash: record.transactionHash,
            expectedChainId: targetChainId,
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
          tokenSymbol: tokenConfig.symbol,
          tokenAddress: tokenConfig.contractAddress,
          payerAddress: payerCheck.valid ? payerCheck.address : record.payerAddress,
          recipientAddress: authoritativeRecipient,
          chainId: targetChainId,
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
