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

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
export const ERC20_TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)').toLowerCase();

export const SUPPORTED_TOKENS: TokenConfig[] = [
  {
    symbol: 'USDC' as SupportedTokenSymbol,
    name: 'USD Coin (Testnet)',
    decimals: 6,
    contractAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
  },
  {
    symbol: 'USDT' as SupportedTokenSymbol,
    name: 'Tether USD (Mock)',
    decimals: 6,
    contractAddress: '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0',
  },
  {
    symbol: 'DAI' as SupportedTokenSymbol,
    name: 'Dai Stablecoin (Mock)',
    decimals: 18,
    contractAddress: '0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357',
  },
  {
    symbol: 'ETH' as SupportedTokenSymbol,
    name: 'Sepolia ETH (Native)',
    decimals: 18,
    contractAddress: ZERO_ADDRESS,
    isNative: true,
  },
];

export const SEPOLIA_RPC_URLS: string[] = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.org',
  'https://1rpc.io/sepolia',
];

export const SEPOLIA_CONFIG: NetworkConfig = {
  chainId: 11155111,
  name: 'Ethereum Sepolia Testnet',
  rpcUrl: SEPOLIA_RPC_URLS[0],
  explorerUrl: 'https://sepolia.etherscan.io',
  currencySymbol: 'ETH',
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
