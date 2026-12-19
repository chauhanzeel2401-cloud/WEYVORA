/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { RegistryToken, TokenVerificationStatus } from '../config/tokenRegistry.ts';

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
  customTokens?: RegistryToken[];
  defaultChainId?: number;
  defaultTokenId?: string;
  testnetMode: boolean; // true = Sepolia, false = Demo simulation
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
  id: string; // e.g. "INV-1042"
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
  id: string; // e.g. "PLK-7821"
  title: string;
  description: string;
  amount: number; // 0 if custom amount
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
