/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import type { OnChainVerificationOutput } from '../../database/models/ledgerTypes.ts';
import {
  ERC20_TRANSFER_TOPIC,
  SEPOLIA_CONFIG,
  SEPOLIA_RPC_URLS,
  ZERO_ADDRESS,
  validateAndNormalizeAddress,
} from '../config/blockchain.ts';

export async function verifySepoliaTransactionOnChain(params: {
  transactionHash: string;
  expectedRecipient: string;
  expectedAmount: number;
  expectedTokenAddress: string;
  expectedDecimals: number;
}): Promise<OnChainVerificationOutput> {
  const {
    transactionHash,
    expectedRecipient,
    expectedAmount,
    expectedTokenAddress,
    expectedDecimals,
  } = params;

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

  const normalizedRecipient = recipientCheck.address.toLowerCase();
  const normalizedToken = tokenCheck.address.toLowerCase();
  const expectedUnits = ethers.parseUnits(expectedAmount.toString(), expectedDecimals);

  let lastError = 'Unable to query Ethereum Sepolia RPC.';

  for (const rpcUrl of SEPOLIA_RPC_URLS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl, SEPOLIA_CONFIG.chainId, {
        staticNetwork: true,
      });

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
          reason: 'Transaction not yet confirmed in a Sepolia block.',
        };
      }

      if (receipt.status === 0) {
        return {
          verified: false,
          status: 'failed',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
          reason: 'Transaction reverted on Ethereum Sepolia.',
        };
      }

      if (normalizedToken === ZERO_ADDRESS) {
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
            reason: `No verified ERC-20 transfer to ${expectedRecipient} found on contract ${expectedTokenAddress}.`,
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
      lastError = err instanceof Error ? err.message : 'Sepolia RPC query failed.';
    }
  }

  return {
    verified: false,
    status: 'failed',
    confirmations: 0,
    reason: `Blockchain verification could not complete: ${lastError}`,
  };
}
