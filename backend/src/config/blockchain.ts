/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import type {
  NetworkConfig,
  SupportedTokenSymbol,
  TokenConfig,
} from '../../database/models/ledgerTypes.ts';
import {
  ERC20_TRANSFER_TOPIC,
  SUPPORTED_NETWORKS,
  VERIFIED_TOKEN_REGISTRY,
  ZERO_ADDRESS,
  getNetworkByChainId,
} from './tokenRegistry.ts';

export { ZERO_ADDRESS, ERC20_TRANSFER_TOPIC, SUPPORTED_NETWORKS };

const SEPOLIA_NETWORK = getNetworkByChainId(11155111)!;

export const SUPPORTED_TOKENS: TokenConfig[] = VERIFIED_TOKEN_REGISTRY.filter(
  (t) => t.chainId === 11155111 && (t.isDefaultForSymbol || t.symbol === 'ETH')
).map((t) => ({
  id: t.id,
  chainId: t.chainId,
  symbol: t.symbol as SupportedTokenSymbol,
  name: t.displayName,
  decimals: t.decimals,
  contractAddress: t.contractAddress,
  isNative: t.tokenType === 'native',
  verificationStatus: t.verificationStatus,
}));

export const SEPOLIA_RPC_URLS: string[] = SEPOLIA_NETWORK.rpcUrls;

export const SEPOLIA_CONFIG: NetworkConfig = {
  chainId: SEPOLIA_NETWORK.chainId,
  name: SEPOLIA_NETWORK.name,
  rpcUrl: SEPOLIA_NETWORK.rpcUrls[0],
  explorerUrl: SEPOLIA_NETWORK.explorerUrl,
  currencySymbol: SEPOLIA_NETWORK.nativeCurrency.symbol,
};

export interface AddressValidationOptions {
  allowZero?: boolean;
}

export type AddressValidationResult =
  | { valid: true; address: string; error?: undefined }
  | { valid: false; address?: undefined; error: string };

const ETH_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/**
 * Validates an Ethereum address using ethers.js v6 rules without silently
 * mutating mistyped mixed-case addresses. Valid lowercase/uppercase addresses
 * are normalized to canonical EIP-55 checksum form.
 */
export function validateAndNormalizeAddress(
  raw: string | undefined | null,
  label = 'Ethereum address',
  options: AddressValidationOptions = {}
): AddressValidationResult {
  const { allowZero = false } = options;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';

  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }

  if (!ETH_ADDRESS_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: `${label} is not a valid Ethereum address format. Expected 0x followed by 40 hexadecimal characters.`,
    };
  }

  let normalized: string;
  try {
    normalized = ethers.getAddress(trimmed);
  } catch {
    return {
      valid: false,
      error: `${label} (${trimmed}) has an invalid EIP-55 checksum. Please double-check the address capitalization or re-enter it directly from your wallet.`,
    };
  }

  if (!allowZero && normalized === ethers.ZeroAddress) {
    return {
      valid: false,
      error: `${label} cannot be the zero address (${ethers.ZeroAddress}).`,
    };
  }

  return { valid: true, address: normalized };
}
