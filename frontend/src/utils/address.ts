/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';

export interface AddressValidationOptions {
  allowZero?: boolean;
}

export type AddressValidationResult =
  | { valid: true; address: string }
  | { valid: false; error: string };

const ETH_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/**
 * Validates an Ethereum address using ethers.js v6 rules without silently
 * mutating mistyped mixed-case addresses:
 * - Valid all-lowercase or all-uppercase 40-hex addresses are accepted and
 *   normalized to canonical EIP-55 checksum casing via ethers.getAddress().
 * - Mixed-case addresses must pass strict EIP-55 checksum validation; an
 *   invalid mixed-case checksum is rejected with a descriptive error.
 * - Zero address is rejected unless options.allowZero is true (native ETH).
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

export function isValidEthereumAddress(
  raw: string | undefined | null,
  options: AddressValidationOptions = {}
): boolean {
  return validateAndNormalizeAddress(raw, 'Ethereum address', options).valid;
}

export function tryNormalizeAddress(raw: string | undefined | null): string | null {
  const result = validateAndNormalizeAddress(raw, 'Ethereum address', { allowZero: true });
  return result.valid ? result.address : null;
}
