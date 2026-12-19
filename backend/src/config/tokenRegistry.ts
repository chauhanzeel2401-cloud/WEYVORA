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
  id: string;
  chainId: number;
  networkName: string;
  symbol: SupportedTokenSymbol | string;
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

export const ZERO_ADDRESS = ethers.ZeroAddress;
export const ERC20_TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)').toLowerCase();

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

export const VERIFIED_TOKEN_REGISTRY: RegistryToken[] = [
  // Ethereum Sepolia Testnet (chainId: 11155111)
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

  // Ethereum Mainnet (chainId: 1)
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

export function resolveDefaultTokenForSymbol(
  chainId: number,
  symbol: string,
  acceptedTokenIds?: string[],
  customTokens: RegistryToken[] = []
): RegistryToken | null {
  const upper = symbol.trim().toUpperCase();
  const matches = getTokensForChain(chainId, customTokens).filter(
    (t) => t.symbol.toUpperCase() === upper || t.onChainSymbol?.toUpperCase() === upper
  );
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

export function buildCustomTokenId(chainId: number, contractAddress: string): string {
  return `custom:${chainId}:${contractAddress.toLowerCase()}`;
}

export function safeParseTokenUnits(amount: number | string, decimals: number): bigint | null {
  try {
    const raw = typeof amount === 'number' ? amount.toString() : amount.trim();
    if (!raw || Number(raw) <= 0 || !Number.isFinite(Number(raw))) return null;
    const fixed = raw.includes('e') || raw.includes('E')
      ? Number(raw).toFixed(Math.min(decimals, 18)).replace(/\.?0+$/, '')
      : raw;
    return ethers.parseUnits(fixed, decimals);
  } catch {
    return null;
  }
}

export const ERC20_METADATA_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
] as const;

export interface VerifiedOnChainTokenResult {
  ok: true;
  token: RegistryToken;
  alreadyInRegistry: boolean;
  error?: undefined;
}

export interface VerifyOnChainTokenFailure {
  ok: false;
  error: string;
  token?: undefined;
  alreadyInRegistry?: undefined;
}

/**
 * Verifies a candidate ERC-20 contract directly on the specified EVM network
 * (code exists, responds to name/symbol/decimals/balanceOf).
 */
export async function verifyErc20ContractOnChain(
  chainId: number,
  rawContractAddress: string
): Promise<VerifiedOnChainTokenResult | VerifyOnChainTokenFailure> {
  const network = getNetworkByChainId(chainId);
  if (!network) {
    return { ok: false, error: `Unsupported blockchain network (Chain ID ${chainId}).` };
  }

  const trimmed = rawContractAddress.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Invalid token contract address format. Expected 0x followed by 40 hex characters.',
    };
  }

  let checksumAddress: string;
  try {
    checksumAddress = ethers.getAddress(trimmed);
  } catch {
    return {
      ok: false,
      error: `Token contract address (${trimmed}) has an invalid EIP-55 checksum.`,
    };
  }

  if (checksumAddress === ZERO_ADDRESS) {
    return {
      ok: false,
      error: 'Zero address is reserved for native ETH and cannot be added as a custom ERC-20 token.',
    };
  }

  const existing = findRegistryTokenByAddress(chainId, checksumAddress);
  if (existing) {
    return { ok: true, token: existing, alreadyInRegistry: true };
  }

  let lastError = 'Unable to reach RPC for token verification.';
  for (const rpcUrl of network.rpcUrls) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl, network.chainId, {
        staticNetwork: true,
      });
      const code = await provider.getCode(checksumAddress);
      if (!code || code === '0x') {
        return {
          ok: false,
          error: `No smart contract deployed at ${checksumAddress} on ${network.name}.`,
        };
      }

      const contract = new ethers.Contract(checksumAddress, ERC20_METADATA_ABI, provider);
      const [name, symbol, decimalsRaw] = await Promise.all([
        contract.name() as Promise<string>,
        contract.symbol() as Promise<string>,
        contract.decimals() as Promise<bigint>,
        contract.balanceOf(ZERO_ADDRESS) as Promise<bigint>,
      ]);

      const decimals = Number(decimalsRaw);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
        return {
          ok: false,
          error: 'Contract returned invalid ERC-20 decimal precision.',
        };
      }

      const cleanSymbol = String(symbol || '').trim();
      const cleanName = String(name || '').trim();
      if (!cleanSymbol || !cleanName) {
        return {
          ok: false,
          error: 'Contract does not expose valid ERC-20 name/symbol metadata.',
        };
      }

      return {
        ok: true,
        alreadyInRegistry: false,
        token: {
          id: buildCustomTokenId(chainId, checksumAddress),
          chainId,
          networkName: network.name,
          symbol: cleanSymbol,
          onChainSymbol: cleanSymbol,
          displayName: `${cleanName} (Custom)`,
          contractAddress: checksumAddress,
          decimals,
          tokenType: 'erc20',
          verificationStatus: 'custom_verified',
          paymentSupported: true,
          isTestnet: network.isTestnet,
          isCustom: true,
          notes: `Merchant-added ERC-20 verified on ${network.name}.`,
        },
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : 'RPC metadata verification failed.';
    }
  }

  return {
    ok: false,
    error: `Failed to verify ERC-20 contract on ${network.name}: ${lastError}`,
  };
}
