/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';

export type SupportedTokenSymbol = 'USDC' | 'USDT' | 'DAI' | 'ETH';

export type TokenVerificationStatus =
  | 'official_mainnet'
  | 'testnet_approved'
  | 'approved_mock'
  | 'custom_verified';

export interface NetworkDefinition {
  chainId: number;
  chainIdHex: string;
  name: string;
  shortName: string;
  isTestnet: boolean;
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
  };
  rpcUrls: string[];
  explorerUrl: string;
  defaultEnabled: boolean;
}

export interface RegistryToken {
  /** Stable unique identifier: "<networkSlug>:<variant>" or "custom:<chainId>:<lowercaseAddress>" */
  id: string;
  chainId: number;
  networkName: string;
  symbol: SupportedTokenSymbol | string;
  /** On-chain symbol() return value if different (e.g. "USD₮") */
  onChainSymbol?: string;
  displayName: string;
  contractAddress: string;
  decimals: number;
  tokenType: 'native' | 'erc20';
  verificationStatus: TokenVerificationStatus;
  paymentSupported: boolean;
  isTestnet: boolean;
  isDefaultForSymbol?: boolean;
  isCustom?: boolean;
  notes?: string;
}

export interface DetectedTokenBalance {
  token: RegistryToken;
  rawBalance: bigint;
  formattedBalance: string;
  hasBalance: boolean;
  isLoading?: boolean;
  error?: string | null;
}

export interface InvoiceTokenMatchTarget {
  chainId: number;
  tokenSymbol: string;
  tokenAddress: string;
  tokenDecimals: number;
  tokenId?: string;
  acceptedTokenIds?: string[];
  amount: number;
}

export interface InvoiceTokenMatchResult {
  primaryToken: RegistryToken | null;
  primaryTokenAccepted: boolean;
  isWrongNetwork: boolean;
  expectedChainId: number;
  walletChainId: number | null;
  requiredUnits: bigint | null;
  primaryBalance: DetectedTokenBalance | null;
  hasSufficientPrimaryBalance: boolean;
  /** Other contracts on the same chain with the same symbol (e.g. another USDT deployment) */
  sameSymbolConflicts: DetectedTokenBalance[];
  /** Other tokens the customer has sufficient balance for AND that the invoice explicitly accepts */
  acceptedAlternativesWithBalance: DetectedTokenBalance[];
  /** All other tokens on the chain with non-zero balance that are NOT accepted for this invoice */
  unacceptedWithBalance: DetectedTokenBalance[];
  shortfallFormatted: string | null;
}

export const ZERO_ADDRESS = ethers.ZeroAddress;

export const SUPPORTED_NETWORKS: NetworkDefinition[] = [
  {
    chainId: 11155111,
    chainIdHex: '0xaa36a7',
    name: 'Ethereum Sepolia Testnet',
    shortName: 'Sepolia',
    isTestnet: true,
    nativeCurrency: {
      name: 'Sepolia Ether',
      symbol: 'ETH',
      decimals: 18,
    },
    rpcUrls: [
      'https://ethereum-sepolia-rpc.publicnode.com',
      'https://rpc.sepolia.org',
      'https://1rpc.io/sepolia',
    ],
    explorerUrl: 'https://sepolia.etherscan.io',
    defaultEnabled: true,
  },
  {
    chainId: 1,
    chainIdHex: '0x1',
    name: 'Ethereum Mainnet',
    shortName: 'Mainnet',
    isTestnet: false,
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
    rpcUrls: [
      'https://ethereum-rpc.publicnode.com',
      'https://eth.llamarpc.com',
    ],
    explorerUrl: 'https://etherscan.io',
    defaultEnabled: false,
  },
];

/**
 * Verified multi-network token registry.
 * - Mainnet addresses are official canonical deployments.
 * - Sepolia addresses are live-verified contracts on chainId 11155111.
 * - Tokens are ALWAYS matched by (chainId, contractAddress) — never by symbol alone.
 */
export const VERIFIED_TOKEN_REGISTRY: RegistryToken[] = [
  // ---------------------------------------------------------------------------
  // Ethereum Sepolia Testnet (chainId: 11155111)
  // ---------------------------------------------------------------------------
  {
    id: 'sepolia:usdt-tether',
    chainId: 11155111,
    networkName: 'Ethereum Sepolia Testnet',
    symbol: 'USDT',
    onChainSymbol: 'USD₮',
    displayName: 'Tether USD (Sepolia USD₮)',
    contractAddress: '0xd077A400968890Eacc75cdc901F0356c943e4fDb',
    decimals: 6,
    tokenType: 'erc20',
    verificationStatus: 'testnet_approved',
    paymentSupported: true,
    isTestnet: true,
    isDefaultForSymbol: true,
    notes: 'Sepolia Tether USD₮ deployment (verified on-chain: 6 decimals).',
  },
  {
    id: 'sepolia:usdt-aave',
    chainId: 11155111,
    networkName: 'Ethereum Sepolia Testnet',
    symbol: 'USDT',
    onChainSymbol: 'USDT',
    displayName: 'USDT (Aave Sepolia Test Mock)',
    contractAddress: '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0',
    decimals: 6,
    tokenType: 'erc20',
    verificationStatus: 'approved_mock',
    paymentSupported: true,
    isTestnet: true,
    notes: 'Aave V3 Sepolia faucet mock USDT (separate balance from Sepolia USD₮).',
  },
  {
    id: 'sepolia:usdc-circle',
    chainId: 11155111,
    networkName: 'Ethereum Sepolia Testnet',
    symbol: 'USDC',
    onChainSymbol: 'USDC',
    displayName: 'USD Coin (Circle Sepolia)',
    contractAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    decimals: 6,
    tokenType: 'erc20',
    verificationStatus: 'testnet_approved',
    paymentSupported: true,
    isTestnet: true,
    isDefaultForSymbol: true,
    notes: 'Circle official Sepolia testnet USDC (6 decimals).',
  },
  {
    id: 'sepolia:dai-aave',
    chainId: 11155111,
    networkName: 'Ethereum Sepolia Testnet',
    symbol: 'DAI',
    onChainSymbol: 'DAI',
    displayName: 'DAI (Aave Sepolia Test Mock)',
    contractAddress: '0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357',
    decimals: 18,
    tokenType: 'erc20',
    verificationStatus: 'approved_mock',
    paymentSupported: true,
    isTestnet: true,
    isDefaultForSymbol: true,
    notes: 'Aave V3 Sepolia faucet mock DAI (18 decimals).',
  },
  {
    id: 'sepolia:eth-native',
    chainId: 11155111,
    networkName: 'Ethereum Sepolia Testnet',
    symbol: 'ETH',
    onChainSymbol: 'ETH',
    displayName: 'Sepolia ETH (Native)',
    contractAddress: ZERO_ADDRESS,
    decimals: 18,
    tokenType: 'native',
    verificationStatus: 'testnet_approved',
    paymentSupported: true,
    isTestnet: true,
    isDefaultForSymbol: true,
    notes: 'Native gas and settlement token on Ethereum Sepolia.',
  },

  // ---------------------------------------------------------------------------
  // Ethereum Mainnet (chainId: 1)
  // ---------------------------------------------------------------------------
  {
    id: 'mainnet:usdc-official',
    chainId: 1,
    networkName: 'Ethereum Mainnet',
    symbol: 'USDC',
    onChainSymbol: 'USDC',
    displayName: 'USD Coin (Official Mainnet)',
    contractAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    decimals: 6,
    tokenType: 'erc20',
    verificationStatus: 'official_mainnet',
    paymentSupported: true,
    isTestnet: false,
    isDefaultForSymbol: true,
    notes: 'Official Circle USDC contract on Ethereum Mainnet (real funds).',
  },
  {
    id: 'mainnet:usdt-official',
    chainId: 1,
    networkName: 'Ethereum Mainnet',
    symbol: 'USDT',
    onChainSymbol: 'USDT',
    displayName: 'Tether USD (Official Mainnet)',
    contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    tokenType: 'erc20',
    verificationStatus: 'official_mainnet',
    paymentSupported: true,
    isTestnet: false,
    isDefaultForSymbol: true,
    notes: 'Official Tether USDT contract on Ethereum Mainnet (real funds).',
  },
  {
    id: 'mainnet:dai-official',
    chainId: 1,
    networkName: 'Ethereum Mainnet',
    symbol: 'DAI',
    onChainSymbol: 'DAI',
    displayName: 'Dai Stablecoin (Official Mainnet)',
    contractAddress: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    decimals: 18,
    tokenType: 'erc20',
    verificationStatus: 'official_mainnet',
    paymentSupported: true,
    isTestnet: false,
    isDefaultForSymbol: true,
    notes: 'Official DAI contract on Ethereum Mainnet (real funds).',
  },
  {
    id: 'mainnet:eth-native',
    chainId: 1,
    networkName: 'Ethereum Mainnet',
    symbol: 'ETH',
    onChainSymbol: 'ETH',
    displayName: 'Ethereum ETH (Native Mainnet)',
    contractAddress: ZERO_ADDRESS,
    decimals: 18,
    tokenType: 'native',
    verificationStatus: 'official_mainnet',
    paymentSupported: true,
    isTestnet: false,
    isDefaultForSymbol: true,
    notes: 'Native Ether on Ethereum Mainnet (real funds).',
  },
];

export const DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS: number[] = [11155111];
export const DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS: string[] = VERIFIED_TOKEN_REGISTRY.filter(
  (t) => t.chainId === 11155111
).map((t) => t.id);

export const VERIFICATION_LABELS: Record<TokenVerificationStatus, string> = {
  official_mainnet: 'Official Mainnet',
  testnet_approved: 'Testnet Approved',
  approved_mock: 'Approved Mock',
  custom_verified: 'Custom Verified',
};

export function getNetworkByChainId(chainId: number | null | undefined): NetworkDefinition | null {
  if (typeof chainId !== 'number') return null;
  return SUPPORTED_NETWORKS.find((n) => n.chainId === chainId) || null;
}

export function getAllAvailableTokens(customTokens: RegistryToken[] = []): RegistryToken[] {
  const seen = new Set(
    VERIFIED_TOKEN_REGISTRY.map((t) => `${t.chainId}:${t.contractAddress.toLowerCase()}`)
  );
  const merged = [...VERIFIED_TOKEN_REGISTRY];
  for (const custom of customTokens) {
    const key = `${custom.chainId}:${custom.contractAddress.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push({ ...custom, isCustom: true, verificationStatus: 'custom_verified' });
    }
  }
  return merged;
}

export function getTokensForChain(
  chainId: number,
  customTokens: RegistryToken[] = []
): RegistryToken[] {
  return getAllAvailableTokens(customTokens).filter(
    (t) => t.chainId === chainId && t.paymentSupported
  );
}

export function findRegistryTokenById(
  tokenId: string | undefined | null,
  customTokens: RegistryToken[] = []
): RegistryToken | null {
  if (!tokenId) return null;
  const target = tokenId.trim().toLowerCase();
  return getAllAvailableTokens(customTokens).find((t) => t.id.toLowerCase() === target) || null;
}

/**
 * Strict lookup by (chainId, contractAddress). Never falls back to symbol matching.
 */
export function findRegistryTokenByAddress(
  chainId: number,
  contractAddress: string | undefined | null,
  customTokens: RegistryToken[] = []
): RegistryToken | null {
  if (!contractAddress) return null;
  const lower = contractAddress.trim().toLowerCase();
  return (
    getAllAvailableTokens(customTokens).find(
      (t) => t.chainId === chainId && t.contractAddress.toLowerCase() === lower
    ) || null
  );
}

export function findTokensBySymbolOnChain(
  chainId: number,
  symbol: string,
  customTokens: RegistryToken[] = []
): RegistryToken[] {
  const upper = symbol.trim().toUpperCase();
  return getTokensForChain(chainId, customTokens).filter(
    (t) => t.symbol.toUpperCase() === upper || t.onChainSymbol?.toUpperCase() === upper
  );
}

export function normalizeSymbolKey(symbol: string): string {
  const cleaned = symbol.trim().toUpperCase();
  if (cleaned === 'USD₮' || cleaned === 'USD₮0') return 'USDT';
  return cleaned;
}

export function buildCustomTokenId(chainId: number, contractAddress: string): string {
  return `custom:${chainId}:${contractAddress.toLowerCase()}`;
}

export function resolveDefaultTokenForSymbol(
  chainId: number,
  symbol: string,
  acceptedTokenIds?: string[],
  customTokens: RegistryToken[] = []
): RegistryToken | null {
  const matches = findTokensBySymbolOnChain(chainId, symbol, customTokens);
  if (matches.length === 0) return null;
  if (acceptedTokenIds && acceptedTokenIds.length > 0) {
    const allowedSet = new Set(acceptedTokenIds.map((id) => id.toLowerCase()));
    const acceptedDefault = matches.find(
      (t) => allowedSet.has(t.id.toLowerCase()) && t.isDefaultForSymbol
    );
    if (acceptedDefault) return acceptedDefault;
    const anyAccepted = matches.find((t) => allowedSet.has(t.id.toLowerCase()));
    if (anyAccepted) return anyAccepted;
  }
  return matches.find((t) => t.isDefaultForSymbol) || matches[0];
}

export function safeParseTokenUnits(amount: number | string, decimals: number): bigint | null {
  try {
    const raw = typeof amount === 'number' ? amount.toString() : amount.trim();
    if (!raw || Number(raw) <= 0 || !Number.isFinite(Number(raw))) return null;
    // Avoid scientific notation issues when passing numbers to parseUnits
    const fixed = raw.includes('e') || raw.includes('E')
      ? Number(raw).toFixed(Math.min(decimals, 18)).replace(/\.?0+$/, '')
      : raw;
    return ethers.parseUnits(fixed, decimals);
  } catch {
    return null;
  }
}

/**
 * Matches a customer's detected on-chain wallet balances against an invoice's
 * immutable token snapshot. Strictly distinguishes contracts by (chainId, address).
 */
export function matchWalletBalancesToInvoice(
  invoice: InvoiceTokenMatchTarget,
  walletChainId: number | null,
  detectedBalances: DetectedTokenBalance[],
  customTokens: RegistryToken[] = []
): InvoiceTokenMatchResult {
  const expectedChainId = invoice.chainId || 11155111;
  const isWrongNetwork = walletChainId !== null && walletChainId !== expectedChainId;
  const primaryLower = invoice.tokenAddress.trim().toLowerCase();

  const registryPrimary = findRegistryTokenByAddress(
    expectedChainId,
    invoice.tokenAddress,
    customTokens
  );

  const primaryToken: RegistryToken | null = registryPrimary
    ? registryPrimary
    : {
        id: invoice.tokenId || buildCustomTokenId(expectedChainId, invoice.tokenAddress),
        chainId: expectedChainId,
        networkName: getNetworkByChainId(expectedChainId)?.name || `Chain ${expectedChainId}`,
        symbol: invoice.tokenSymbol,
        displayName: `${invoice.tokenSymbol} (Custom / Unregistered)`,
        contractAddress: invoice.tokenAddress,
        decimals: invoice.tokenDecimals,
        tokenType: primaryLower === ZERO_ADDRESS.toLowerCase() ? 'native' : 'erc20',
        verificationStatus: 'custom_verified',
        paymentSupported: Boolean(registryPrimary),
        isTestnet: getNetworkByChainId(expectedChainId)?.isTestnet ?? false,
      };

  const acceptedIdSet = new Set<string>(
    (invoice.acceptedTokenIds && invoice.acceptedTokenIds.length > 0
      ? invoice.acceptedTokenIds
      : [primaryToken.id]
    ).map((id) => id.toLowerCase())
  );
  // Primary invoice token is always accepted for its own invoice
  acceptedIdSet.add(primaryToken.id.toLowerCase());

  const requiredUnits = safeParseTokenUnits(invoice.amount, primaryToken.decimals);

  const primaryBalance =
    detectedBalances.find(
      (b) =>
        b.token.chainId === expectedChainId &&
        b.token.contractAddress.toLowerCase() === primaryLower
    ) || null;

  const hasSufficientPrimaryBalance = Boolean(
    primaryBalance &&
      requiredUnits !== null &&
      !primaryBalance.error &&
      primaryBalance.rawBalance >= requiredUnits
  );

  let shortfallFormatted: string | null = null;
  if (primaryBalance && requiredUnits !== null && !primaryBalance.error && primaryBalance.rawBalance < requiredUnits) {
    const shortfall = requiredUnits - primaryBalance.rawBalance;
    shortfallFormatted = ethers.formatUnits(shortfall, primaryToken.decimals);
  }

  const normalizedInvoiceSymbol = normalizeSymbolKey(invoice.tokenSymbol);
  const sameSymbolConflicts: DetectedTokenBalance[] = [];
  const acceptedAlternativesWithBalance: DetectedTokenBalance[] = [];
  const unacceptedWithBalance: DetectedTokenBalance[] = [];

  for (const entry of detectedBalances) {
    if (entry.token.chainId !== expectedChainId) continue;
    if (entry.token.contractAddress.toLowerCase() === primaryLower) continue;

    const isSameSymbol =
      normalizeSymbolKey(entry.token.symbol) === normalizedInvoiceSymbol ||
      normalizeSymbolKey(entry.token.onChainSymbol || '') === normalizedInvoiceSymbol;

    if (isSameSymbol && entry.rawBalance > 0n) {
      sameSymbolConflicts.push(entry);
    }

    const isAcceptedAlt = acceptedIdSet.has(entry.token.id.toLowerCase());
    const altRequiredUnits = safeParseTokenUnits(invoice.amount, entry.token.decimals);
    const altSufficient =
      altRequiredUnits !== null && !entry.error && entry.rawBalance >= altRequiredUnits;

    if (isAcceptedAlt && altSufficient) {
      acceptedAlternativesWithBalance.push(entry);
    } else if (!isAcceptedAlt && entry.rawBalance > 0n) {
      unacceptedWithBalance.push(entry);
    }
  }

  return {
    primaryToken,
    primaryTokenAccepted: true,
    isWrongNetwork,
    expectedChainId,
    walletChainId,
    requiredUnits,
    primaryBalance,
    hasSufficientPrimaryBalance,
    sameSymbolConflicts,
    acceptedAlternativesWithBalance,
    unacceptedWithBalance,
    shortfallFormatted,
  };
}
