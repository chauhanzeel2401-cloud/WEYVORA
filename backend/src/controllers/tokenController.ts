/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/auth.ts';
import {
  SUPPORTED_NETWORKS,
  VERIFIED_TOKEN_REGISTRY,
  verifyErc20ContractOnChain,
} from '../config/tokenRegistry.ts';
import { getOrCreateUser } from '../../database/schema/ledgerStore.ts';

export function createTokenController() {
  return {
    getRegistry: async (_req: Request, res: Response): Promise<void> => {
      res.json({
        networks: SUPPORTED_NETWORKS,
        tokens: VERIFIED_TOKEN_REGISTRY,
      });
    },

    verifyCustomToken: async (req: AuthRequest, res: Response): Promise<void> => {
      try {
        await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
        const chainId = Number(req.body?.chainId);
        const contractAddress = String(req.body?.contractAddress || '').trim();

        if (!Number.isInteger(chainId) || chainId <= 0) {
          res.status(400).json({ error: 'Valid numeric chainId is required.' });
          return;
        }
        if (!contractAddress) {
          res.status(400).json({ error: 'Token contractAddress is required.' });
          return;
        }

        const result = await verifyErc20ContractOnChain(chainId, contractAddress);
        if (!result.ok) {
          res.status(400).json({ error: result.error });
          return;
        }

        res.json({
          verified: true,
          alreadyInRegistry: result.alreadyInRegistry,
          token: result.token,
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to verify ERC-20 token contract.';
        res.status(500).json({ error: message });
      }
    },
  };
}
