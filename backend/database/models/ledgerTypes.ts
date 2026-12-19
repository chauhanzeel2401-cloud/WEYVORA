/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type InvoiceStatus =
  | 'draft'
  | 'unpaid'
  | 'payment_pending'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'expired';

export type PaymentStatus =
  | 'pending'
  | 'submitted'
  | 'verifying'
  | 'confirmed'
  | 'failed';

export type RefundStatus =
  | 'requested'
  | 'submitted'
  | 'confirmed'
  | 'failed';

export type SupportedTokenSymbol = 'USDC' | 'USDT' | 'DAI' | 'ETH' | (string & {});

export type TokenVerificationStatus =
  | 'official_mainnet'
  | 'testnet_approved'
  | 'approved_mock'
  | 'custom_verified';

export interface CustomTokenEntry {
  id: string;
  chainId: number;
  networkName: string;
  symbol: string;
  onChainSymbol?: string;
  displayName: string;
  contractAddress: string;
  decimals: number;
  tokenType: 'native' | 'erc20';
  verificationStatus: 'custom_verified';
  paymentSupported: boolean;
  isTestnet: boolean;
  isCustom?: boolean;
  notes?: string;
}

export interface TokenConfig {
  symbol: SupportedTokenSymbol;
  name: string;
  decimals: number;
  contractAddress: string;
  isNative?: boolean;
  id?: string;
  chainId?: number;
  verificationStatus?: TokenVerificationStatus;
}

export interface NetworkConfig {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorerUrl: string;
  currencySymbol: string;
}

export interface BusinessProfile {
  id: string;
  name: string;
  email: string;
  category: string;
  displayCurrency: 'USD' | 'EUR' | 'GBP' | 'CAD';
  preferredToken: SupportedTokenSymbol;
  settlementAddress: string;
  acceptedChainIds?: number[];
  acceptedTokenIds?: string[];
  customTokens?: CustomTokenEntry[];
  defaultChainId?: number;
  defaultTokenId?: string;
  testnetMode: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  company?: string;
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
  invoiceCount: number;
  createdAt: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface Invoice {
  id: string;
  businessId: string;
  merchantName?: string;
  recipientAddress?: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  description: string;
  amount: number;
  tokenSymbol: SupportedTokenSymbol;
  tokenAddress: string;
  tokenId?: string;
  tokenDecimals?: number;
  tokenVerificationStatus?: TokenVerificationStatus;
  acceptedTokenIds?: string[];
  chainId?: number;
  network?: string;
  status: InvoiceStatus;
  lineItems: InvoiceLineItem[];
  notes?: string;
  dueDate: string;
  createdAt: string;
  paidAt?: string;
  paymentHash?: string;
  paymentMode: 'demo' | 'blockchain';
}

export interface PaymentLink {
  id: string;
  title: string;
  description: string;
  amount: number;
  allowCustomAmount: boolean;
  tokenSymbol: SupportedTokenSymbol;
  invoiceId?: string;
  customerId?: string;
  expiresAt?: string;
  isActive: boolean;
  timesUsed: number;
  totalCollected: number;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  customerName: string;
  amount: number;
  tokenSymbol: SupportedTokenSymbol;
  tokenAddress: string;
  payerAddress: string;
  recipientAddress: string;
  chainId: number;
  transactionHash: string;
  status: PaymentStatus;
  mode: 'demo' | 'blockchain';
  submittedAt: string;
  confirmedAt?: string;
  blockNumber?: number;
  refundedAmount: number;
}

export interface RefundRecord {
  id: string;
  paymentId: string;
  invoiceId: string;
  amount: number;
  tokenSymbol: SupportedTokenSymbol;
  reason: string;
  status: RefundStatus;
  transactionHash?: string;
  mode: 'demo' | 'blockchain';
  requestedAt: string;
  completedAt?: string;
}

export interface ActivityNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'payment' | 'invoice' | 'refund' | 'system';
}

export type AppMode = 'demo' | 'sepolia';

export interface ModeBucket {
  profile: BusinessProfile;
  customers: Customer[];
  invoices: Invoice[];
  paymentLinks: PaymentLink[];
  transactions: PaymentRecord[];
  refunds: RefundRecord[];
  notifications: ActivityNotification[];
}

export interface WeyvoraDb {
  demo: ModeBucket;
  sepolia: ModeBucket;
}

export interface OnChainVerificationOutput {
  verified: boolean;
  status: 'verified' | 'failed' | 'pending';
  blockNumber?: number;
  confirmations: number;
  timestamp?: string;
  reason?: string;
}
