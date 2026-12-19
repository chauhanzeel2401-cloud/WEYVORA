/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import type { OnChainVerificationOutput } from '../../database/models/ledgerTypes.ts';
import { validateAndNormalizeAddress } from '../config/blockchain.ts';
import {
  ERC20_TRANSFER_TOPIC,
  ZERO_ADDRESS,
  getNetworkByChainId,
  safeParseTokenUnits,
} from '../config/tokenRegistry.ts';

export interface EvmVerificationParams {
  transactionHash: string;
  expectedChainId: number;
  expectedRecipient: string;
  expectedAmount: number;
  expectedTokenAddress: string;
  expectedDecimals: number;
}

/**
 * Authoritative multi-network EVM transaction verification:
 * - Verifies RPC network chainId matches expectedChainId
 * - Verifies receipt mined & succeeded (status === 1)
 * - For native ETH: checks tx.to matches recipient and tx.value >= expectedUnits
 * - For ERC-20: checks Transfer(from, to, value) logs emitted ONLY by the exact expectedTokenAddress
 */
export async function verifyEvmTransactionOnChain(
  params: EvmVerificationParams
): Promise<OnChainVerificationOutput> {
  const {
    transactionHash,
    expectedChainId,
    expectedRecipient,
    expectedAmount,
    expectedTokenAddress,
    expectedDecimals,
  } = params;

  const network = getNetworkByChainId(expectedChainId);
  if (!network) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: `Unsupported blockchain network (Chain ID ${expectedChainId}).`,
    };
  }

  if (!/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: 'Invalid transaction hash format.',
    };
  }

  const recipientCheck = validateAndNormalizeAddress(
    expectedRecipient,
    'Merchant settlement address',
    { allowZero: false }
  );
  if (!recipientCheck.valid) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: recipientCheck.error,
    };
  }

  const tokenCheck = validateAndNormalizeAddress(
    expectedTokenAddress,
    'Token contract address',
    { allowZero: true }
  );
  if (!tokenCheck.valid) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: tokenCheck.error,
    };
  }

  const expectedUnits = safeParseTokenUnits(expectedAmount, expectedDecimals);
  if (expectedUnits === null || expectedUnits <= 0n) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: 'Invalid expected payment amount or token decimal precision.',
    };
  }

  const normalizedRecipient = recipientCheck.address.toLowerCase();
  const normalizedToken = tokenCheck.address.toLowerCase();

  let lastError = `Unable to query ${network.name} RPC.`;

  for (const rpcUrl of network.rpcUrls) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl, network.chainId, {
        staticNetwork: true,
      });

      const rpcNetwork = await provider.getNetwork();
      if (Number(rpcNetwork.chainId) !== expectedChainId) {
        lastError = `RPC returned unexpected chain ID ${Number(rpcNetwork.chainId)} (expected ${expectedChainId}).`;
        continue;
      }

      let receipt = await provider.getTransactionReceipt(transactionHash);
      for (let attempt = 0; !receipt && attempt < 4; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        receipt = await provider.getTransactionReceipt(transactionHash);
      }

      if (!receipt) {
        return {
          verified: false,
          status: 'pending',
          confirmations: 0,
          reason: `Transaction not yet confirmed in a ${network.shortName} block.`,
        };
      }

      if (receipt.status === 0) {
        return {
          verified: false,
          status: 'failed',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
          reason: `Transaction reverted on ${network.name}.`,
        };
      }

      if (normalizedToken === ZERO_ADDRESS.toLowerCase()) {
        const tx = await provider.getTransaction(transactionHash);
        if (!tx || !tx.to || tx.to.toLowerCase() !== normalizedRecipient) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Native ETH transfer recipient does not match merchant settlement wallet.',
          };
        }
        if (tx.value < expectedUnits) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Native ETH transfer amount is less than the required invoice total.',
          };
        }
      } else {
        let totalTransferred = 0n;
        for (const log of receipt.logs) {
          if (log.address.toLowerCase() !== normalizedToken) continue;
          if (!log.topics || log.topics.length < 3) continue;
          if (log.topics[0].toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
          const logTo = `0x${log.topics[2].slice(-40)}`.toLowerCase();
          if (logTo === normalizedRecipient) {
            totalTransferred += BigInt(log.data);
          }
        }

        if (totalTransferred === 0n) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: `No verified ERC-20 transfer to ${recipientCheck.address} found on contract ${tokenCheck.address} (${network.shortName}).`,
          };
        }

        if (totalTransferred < expectedUnits) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Transferred ERC-20 amount is less than the invoice amount.',
          };
        }
      }

      const currentBlock = await provider.getBlockNumber();
      return {
        verified: true,
        status: 'verified',
        blockNumber: receipt.blockNumber,
        confirmations: Math.max(1, currentBlock - receipt.blockNumber + 1),
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : `${network.shortName} RPC query failed.`;
    }
  }

  return {
    verified: false,
    status: 'failed',
    confirmations: 0,
    reason: `Blockchain verification could not complete: ${lastError}`,
  };
}

/**
 * Backwards-compatible Sepolia verifier wrapper.
 */
export async function verifySepoliaTransactionOnChain(params: {
  transactionHash: string;
  expectedRecipient: string;
  expectedAmount: number;
  expectedTokenAddress: string;
  expectedDecimals: number;
}): Promise<OnChainVerificationOutput> {
  return verifyEvmTransactionOnChain({
    ...params,
    expectedChainId: 11155111,
  });
}
