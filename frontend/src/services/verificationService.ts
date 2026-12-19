/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import { SEPOLIA_CONFIG } from './storage.ts';
import { validateAndNormalizeAddress } from '../utils/address.ts';
import {
  findRegistryTokenByAddress,
  getNetworkByChainId,
  safeParseTokenUnits,
} from '../config/tokenRegistry.ts';

export interface VerificationCheckParams {
  transactionHash: string;
  expectedRecipient: string;
  expectedAmount: number;
  expectedTokenAddress: string;
  expectedChainId: number;
  expectedDecimals?: number;
  mode: 'demo' | 'blockchain';
}

export interface VerificationResult {
  verified: boolean;
  status: 'verified' | 'failed' | 'pending';
  blockNumber?: number;
  timestamp?: string;
  reason?: string;
  confirmations: number;
}

const ERC20_TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)').toLowerCase();
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

class WeyvoraVerificationService {
  // In-memory set of already processed transaction hashes to guarantee idempotency
  private processedHashes: Set<string> = new Set();

  /**
   * Validates if a transaction has already been settled
   */
  public isAlreadyProcessed(txHash: string): boolean {
    return this.processedHashes.has(txHash.toLowerCase());
  }

  public markProcessed(txHash: string): void {
    this.processedHashes.add(txHash.toLowerCase());
  }

  private resolveDecimals(
    chainId: number,
    tokenAddress: string,
    explicitDecimals?: number
  ): number {
    if (typeof explicitDecimals === 'number') return explicitDecimals;
    return findRegistryTokenByAddress(chainId, tokenAddress)?.decimals ?? 18;
  }

  /**
   * Verify transaction execution on-chain or via demo simulator
   */
  public async verifyPayment(params: VerificationCheckParams): Promise<VerificationResult> {
    const {
      transactionHash,
      expectedRecipient,
      expectedAmount,
      expectedTokenAddress,
      expectedChainId,
      expectedDecimals,
      mode,
    } = params;

    if (!transactionHash || !/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
      return {
        verified: false,
        status: 'failed',
        reason: 'Invalid transaction hash format. Must be a valid 0x-prefixed 32-byte hex string.',
        confirmations: 0,
      };
    }

    // DEMONSTRATION MODE VERIFICATION
    if (mode === 'demo') {
      await new Promise((resolve) => setTimeout(resolve, 600));
      this.markProcessed(transactionHash);
      return {
        verified: true,
        status: 'verified',
        blockNumber: 6830192 + Math.floor(Math.random() * 50),
        timestamp: new Date().toISOString(),
        confirmations: 12,
      };
    }

    // MULTI-NETWORK ON-CHAIN VERIFICATION
    const targetNetwork = getNetworkByChainId(expectedChainId);
    if (!targetNetwork) {
      return {
        verified: false,
        status: 'failed',
        reason: `Unsupported blockchain network (Chain ID ${expectedChainId}).`,
        confirmations: 0,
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
        reason: recipientCheck.error,
        confirmations: 0,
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
        reason: tokenCheck.error,
        confirmations: 0,
      };
    }

    const canonicalRecipient = recipientCheck.address;
    const canonicalTokenAddress = tokenCheck.address;

    // Try injected provider first if already on the exact target network
    if (typeof window !== 'undefined') {
      const eth = (window as unknown as { ethereum?: ethers.Eip1193Provider }).ethereum;
      if (eth) {
        try {
          const browserProvider = new ethers.BrowserProvider(eth);
          const network = await browserProvider.getNetwork();
          if (Number(network.chainId) === expectedChainId) {
            return await this.verifyWithProvider(browserProvider, {
              transactionHash,
              expectedChainId,
              expectedRecipient: canonicalRecipient,
              expectedAmount,
              expectedTokenAddress: canonicalTokenAddress,
              expectedDecimals,
            });
          }
        } catch {
          // Fall through to public RPCs for targetNetwork
        }
      }
    }

    let lastError = `RPC verification lookup failed on ${targetNetwork.name}.`;
    for (const rpcUrl of targetNetwork.rpcUrls) {
      try {
        const provider = new ethers.JsonRpcProvider(rpcUrl, targetNetwork.chainId, {
          staticNetwork: true,
        });
        const result = await this.verifyWithProvider(provider, {
          transactionHash,
          expectedChainId,
          expectedRecipient: canonicalRecipient,
          expectedAmount,
          expectedTokenAddress: canonicalTokenAddress,
          expectedDecimals,
        });
        if (result.verified || result.status === 'failed') {
          return result;
        }
        return result;
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : 'RPC verification lookup failed.';
      }
    }

    return {
      verified: false,
      status: 'failed',
      reason: `On-chain verification error: ${lastError}`,
      confirmations: 0,
    };
  }

  private async verifyWithProvider(
    provider: ethers.Provider,
    params: {
      transactionHash: string;
      expectedChainId: number;
      expectedRecipient: string;
      expectedAmount: number;
      expectedTokenAddress: string;
      expectedDecimals?: number;
    }
  ): Promise<VerificationResult> {
    const {
      transactionHash,
      expectedChainId,
      expectedRecipient,
      expectedAmount,
      expectedTokenAddress,
      expectedDecimals,
    } = params;

    let receipt = await provider.getTransactionReceipt(transactionHash);
    // Poll briefly if RPC node hasn't indexed the newly mined block yet
    for (let attempt = 0; !receipt && attempt < 5; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      receipt = await provider.getTransactionReceipt(transactionHash);
    }

    if (!receipt) {
      return {
        verified: false,
        status: 'pending',
        reason: 'Transaction is pending or awaiting inclusion in a Sepolia block.',
        confirmations: 0,
      };
    }

    if (receipt.status === 0) {
      return {
        verified: false,
        status: 'failed',
        reason: 'Transaction execution reverted on Sepolia EVM.',
        blockNumber: receipt.blockNumber,
        confirmations: 0,
      };
    }

    const normalizedRecipient = expectedRecipient.toLowerCase();
    const normalizedToken = expectedTokenAddress.toLowerCase();
    const decimals = this.resolveDecimals(expectedChainId, expectedTokenAddress, expectedDecimals);
    const expectedUnits = safeParseTokenUnits(expectedAmount, decimals);
    if (expectedUnits === null || expectedUnits <= 0n) {
      return {
        verified: false,
        status: 'failed',
        reason: 'Invalid expected payment amount or token decimal precision.',
        blockNumber: receipt.blockNumber,
        confirmations: 0,
      };
    }

    if (normalizedToken === ZERO_ADDRESS) {
      // Native Sepolia ETH transfer verification
      const tx = await provider.getTransaction(transactionHash);
      if (!tx || !tx.to || tx.to.toLowerCase() !== normalizedRecipient) {
        return {
          verified: false,
          status: 'failed',
          reason: 'Transaction recipient does not match merchant settlement address.',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
        };
      }
      if (tx.value < expectedUnits) {
        return {
          verified: false,
          status: 'failed',
          reason: 'Transferred ETH value is less than the required invoice amount.',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
        };
      }
    } else {
      // ERC-20 Transfer(from, to, value) event log verification (USDC / USDT / DAI)
      let totalTransferred = 0n;
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== normalizedToken) continue;
        if (!log.topics || log.topics.length < 3) continue;
        if (log.topics[0].toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;

        const logToAddress = `0x${log.topics[2].slice(-40)}`.toLowerCase();
        if (logToAddress === normalizedRecipient) {
          totalTransferred += BigInt(log.data);
        }
      }

      if (totalTransferred === 0n) {
        return {
          verified: false,
          status: 'failed',
          reason: `No verified ERC-20 transfer to merchant settlement address found on token contract ${expectedTokenAddress}.`,
          blockNumber: receipt.blockNumber,
          confirmations: 0,
        };
      }

      if (totalTransferred < expectedUnits) {
        return {
          verified: false,
          status: 'failed',
          reason: 'On-chain transferred token amount is less than the required invoice amount.',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
        };
      }
    }

    const currentBlock = await provider.getBlockNumber();
    const confirmations = Math.max(1, currentBlock - receipt.blockNumber + 1);

    this.markProcessed(transactionHash);

    return {
      verified: true,
      status: 'verified',
      blockNumber: receipt.blockNumber,
      timestamp: new Date().toISOString(),
      confirmations,
    };
  }
}

export const weyvoraVerification = new WeyvoraVerificationService();
