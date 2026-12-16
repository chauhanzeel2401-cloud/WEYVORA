/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Format currency with tabular precision without floating point inaccuracies.
 */
export function formatCurrency(amount: number, currency = 'USD'): string {
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatter.format(amount);
}

/**
 * Format crypto token amount with clean token symbol
 */
export function formatTokenAmount(amount: number, symbol: string): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(amount);
  return `${formatted} ${symbol}`;
}

/**
 * Convert human readable token decimal string to BigInt units safely
 */
export function parseTokenUnits(amountStr: string, decimals = 6): bigint {
  const cleanStr = amountStr.trim();
  if (!cleanStr || isNaN(Number(cleanStr))) {
    return 0n;
  }
  const parts = cleanStr.split('.');
  const whole = parts[0] || '0';
  let fraction = parts[1] || '';
  
  if (fraction.length > decimals) {
    fraction = fraction.slice(0, decimals);
  } else {
    fraction = fraction.padEnd(decimals, '0');
  }

  const combined = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
  return BigInt(combined || '0');
}

/**
 * Convert BigInt units back to human readable decimal string
 */
export function formatTokenUnits(units: bigint, decimals = 6): string {
  const str = units.toString().padStart(decimals + 1, '0');
  const whole = str.slice(0, str.length - decimals);
  const fraction = str.slice(str.length - decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Truncate Ethereum transaction hash or address cleanly
 */
export function truncateHash(hash: string, start = 6, end = 4): string {
  if (!hash) return '';
  if (hash.length <= start + end) return hash;
  return `${hash.slice(0, start)}...${hash.slice(-end)}`;
}
