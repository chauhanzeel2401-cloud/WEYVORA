/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ActivityNotification,
  BusinessProfile,
  Customer,
  Invoice,
  ModeBucket,
  PaymentLink,
  PaymentRecord,
  RefundRecord,
} from '../models/ledgerTypes.ts';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const DEFAULT_DEMO_PROFILE: BusinessProfile = {
  id: 'biz-weyvora-01',
  name: 'Aetherion Cloud Systems',
  email: 'finance@aetherion.network',
  category: 'Infrastructure & SaaS',
  displayCurrency: 'USD',
  preferredToken: 'USDC',
  settlementAddress: '0x71C94829FAbC77B820D328904728f321A8929112',
  testnetMode: false,
  createdAt: '2026-09-15T08:00:00.000Z',
};

export const DEFAULT_SEPOLIA_PROFILE: BusinessProfile = {
  id: 'biz-sepolia-01',
  name: 'Aetherion Cloud Systems',
  email: 'finance@aetherion.network',
  category: 'Infrastructure & SaaS',
  displayCurrency: 'USD',
  preferredToken: 'USDC',
  settlementAddress: '0x71C94829FAbC77B820D328904728f321A8929112',
  testnetMode: true,
  createdAt: '2026-10-01T00:00:00.000Z',
};

export const DEFAULT_CUSTOMERS: Customer[] = [
  {
    id: 'cust-101',
    name: 'Kaelen Vance',
    email: 'k.vance@vanguard-ai.io',
    company: 'Vanguard Systems',
    totalInvoiced: 14500,
    totalPaid: 14500,
    outstanding: 0,
    invoiceCount: 3,
    createdAt: '2026-09-18T10:20:00.000Z',
  },
  {
    id: 'cust-102',
    name: 'Elena Rostova',
    email: 'elena@solaris-labs.ch',
    company: 'Solaris Labs GmbH',
    totalInvoiced: 28400,
    totalPaid: 20000,
    outstanding: 8400,
    invoiceCount: 4,
    createdAt: '2026-09-22T14:15:00.000Z',
  },
  {
    id: 'cust-103',
    name: 'Marcus Thorne',
    email: 'mthorne@hyperion-fund.com',
    company: 'Hyperion Capital',
    totalInvoiced: 52000,
    totalPaid: 52000,
    outstanding: 0,
    invoiceCount: 2,
    createdAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'cust-104',
    name: 'Dr. Aris Chen',
    email: 'aris.chen@biometric-compute.org',
    company: 'Biometric Compute Bio',
    totalInvoiced: 12500,
    totalPaid: 0,
    outstanding: 12500,
    invoiceCount: 1,
    createdAt: '2026-10-14T11:45:00.000Z',
  },
];

export const DEFAULT_INVOICES: Invoice[] = [
  {
    id: 'INV-1001',
    businessId: 'biz-weyvora-01',
    customerId: 'cust-103',
    customerName: 'Marcus Thorne',
    customerEmail: 'mthorne@hyperion-fund.com',
    description: 'Q3 Dedicated Validator Infrastructure Cluster & High-Throughput RPC Node Provisioning',
    amount: 32000,
    tokenSymbol: 'USDC',
    tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    status: 'paid',
    lineItems: [
      { id: 'item-1', description: 'Enterprise Validator Node Cluster (Quarterly)', quantity: 1, unitPrice: 24000, total: 24000 },
      { id: 'item-2', description: 'Dedicated Low-Latency WebSocket Relay', quantity: 2, unitPrice: 4000, total: 8000 },
    ],
    notes: 'Payment settled via Weyvora Smart Gateway contract.',
    dueDate: '2026-10-10',
    createdAt: '2026-09-28T10:00:00.000Z',
    paidAt: '2026-10-02T16:42:11.000Z',
    paymentHash: '0x8f2a1b9c3e4d5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01',
    paymentMode: 'demo',
  },
  {
    id: 'INV-1002',
    businessId: 'biz-weyvora-01',
    customerId: 'cust-102',
    customerName: 'Elena Rostova',
    customerEmail: 'elena@solaris-labs.ch',
    description: 'Zero-Knowledge Security Proof Verification & Auditing Retainer',
    amount: 8400,
    tokenSymbol: 'USDC',
    tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    status: 'unpaid',
    lineItems: [
      { id: 'item-1', description: 'ZK-SNARK Circuit Verification Pass', quantity: 1, unitPrice: 6000, total: 6000 },
      { id: 'item-2', description: 'Gas Optimization Diagnostic Report', quantity: 1, unitPrice: 2400, total: 2400 },
    ],
    notes: 'Please settle in USDC or Sepolia test token prior to audit cutoff.',
    dueDate: '2026-11-05',
    createdAt: '2026-10-18T14:30:00.000Z',
    paymentMode: 'demo',
  },
  {
    id: 'INV-1003',
    businessId: 'biz-weyvora-01',
    customerId: 'cust-101',
    customerName: 'Kaelen Vance',
    customerEmail: 'k.vance@vanguard-ai.io',
    description: 'Autonomous Agent Orchestration Pipeline Integration Fee',
    amount: 9500,
    tokenSymbol: 'USDT',
    tokenAddress: '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0',
    status: 'paid',
    lineItems: [
      { id: 'item-1', description: 'Orchestration Core License', quantity: 1, unitPrice: 7500, total: 7500 },
      { id: 'item-2', description: 'Custom Webhook Pipeline Provisioning', quantity: 1, unitPrice: 2000, total: 2000 },
    ],
    notes: 'Standard 30-day payment term.',
    dueDate: '2026-10-25',
    createdAt: '2026-10-05T09:12:00.000Z',
    paidAt: '2026-10-08T11:20:30.000Z',
    paymentHash: '0x3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    paymentMode: 'demo',
  },
  {
    id: 'INV-1004',
    businessId: 'biz-weyvora-01',
    customerId: 'cust-104',
    customerName: 'Dr. Aris Chen',
    customerEmail: 'aris.chen@biometric-compute.org',
    description: 'Decentralized High-Performance Compute Cluster (Monthly)',
    amount: 12500,
    tokenSymbol: 'USDC',
    tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    status: 'unpaid',
    lineItems: [
      { id: 'item-1', description: 'GPU Compute Instances (8x H100)', quantity: 1, unitPrice: 12500, total: 12500 },
    ],
    notes: 'Automatic service suspension if not settled before due date.',
    dueDate: '2026-11-12',
    createdAt: '2026-10-22T08:00:00.000Z',
    paymentMode: 'demo',
  },
];

export const DEFAULT_PAYMENT_LINKS: PaymentLink[] = [
  {
    id: 'PLK-9001',
    title: 'Developer SDK Pro Access',
    description: 'Instant API license for WEYVORA stablecoin checkout integration.',
    amount: 499,
    allowCustomAmount: false,
    tokenSymbol: 'USDC',
    isActive: true,
    timesUsed: 14,
    totalCollected: 6986,
    createdAt: '2026-09-20T12:00:00.000Z',
  },
  {
    id: 'PLK-9002',
    title: 'Enterprise Technical Advisory Retainer',
    description: 'Custom blockchain infrastructure consulting deposit.',
    amount: 5000,
    allowCustomAmount: true,
    tokenSymbol: 'USDC',
    isActive: true,
    timesUsed: 4,
    totalCollected: 20000,
    createdAt: '2026-09-25T15:30:00.000Z',
  },
  {
    id: 'PLK-9003',
    title: 'Smart Contract Verification Deposit',
    description: 'Single-contract automated verification & formal testing session.',
    amount: 1200,
    allowCustomAmount: false,
    tokenSymbol: 'USDT',
    isActive: false,
    timesUsed: 6,
    totalCollected: 7200,
    createdAt: '2026-09-10T11:00:00.000Z',
  },
];

export const DEFAULT_TRANSACTIONS: PaymentRecord[] = [
  {
    id: 'pay-rec-801',
    invoiceId: 'INV-1001',
    customerName: 'Marcus Thorne',
    amount: 32000,
    tokenSymbol: 'USDC',
    tokenAddress: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    payerAddress: '0x4A8128362b535B47D1495945F348F3Ec68F2312b',
    recipientAddress: '0x71C94829FAbC77B820D328904728f321A8929112',
    chainId: 11155111,
    transactionHash: '0x8f2a1b9c3e4d5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01',
    status: 'confirmed',
    mode: 'demo',
    submittedAt: '2026-10-02T16:38:00.000Z',
    confirmedAt: '2026-10-02T16:42:11.000Z',
    blockNumber: 6812903,
    refundedAmount: 0,
  },
  {
    id: 'pay-rec-802',
    invoiceId: 'INV-1003',
    customerName: 'Kaelen Vance',
    amount: 9500,
    tokenSymbol: 'USDT',
    tokenAddress: '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0',
    payerAddress: '0x992B1048f07F37E36f1b3cE0182C98305F8c8A2e',
    recipientAddress: '0x71C94829FAbC77B820D328904728f321A8929112',
    chainId: 11155111,
    transactionHash: '0x3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    status: 'confirmed',
    mode: 'demo',
    submittedAt: '2026-10-08T11:18:10.000Z',
    confirmedAt: '2026-10-08T11:20:30.000Z',
    blockNumber: 6824109,
    refundedAmount: 1500,
  },
];

export const DEFAULT_REFUNDS: RefundRecord[] = [
  {
    id: 'ref-501',
    paymentId: 'pay-rec-802',
    invoiceId: 'INV-1003',
    amount: 1500,
    tokenSymbol: 'USDT',
    reason: 'SLA credit for 4-hour scheduled maintenance window',
    status: 'confirmed',
    transactionHash: '0x7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01a2b3c4d5e6f7a8b9',
    mode: 'demo',
    requestedAt: '2026-10-12T14:00:00.000Z',
    completedAt: '2026-10-12T14:03:45.000Z',
  },
];

export const DEFAULT_NOTIFICATIONS: ActivityNotification[] = [
  {
    id: 'notif-1',
    title: 'Payment Confirmed',
    message: 'Invoice INV-1001 for 32,000 USDC was settled on-chain.',
    timestamp: '2026-10-02T16:42:11.000Z',
    read: false,
    type: 'payment',
  },
  {
    id: 'notif-2',
    title: 'Partial Refund Processed',
    message: 'Refund REF-501 of 1,500 USDT completed for INV-1003.',
    timestamp: '2026-10-12T14:03:45.000Z',
    read: true,
    type: 'refund',
  },
];

export function createInitialDemoBucket(): ModeBucket {
  return {
    profile: clone(DEFAULT_DEMO_PROFILE),
    customers: clone(DEFAULT_CUSTOMERS),
    invoices: clone(DEFAULT_INVOICES),
    paymentLinks: clone(DEFAULT_PAYMENT_LINKS),
    transactions: clone(DEFAULT_TRANSACTIONS),
    refunds: clone(DEFAULT_REFUNDS),
    notifications: clone(DEFAULT_NOTIFICATIONS),
  };
}

export function createEmptySepoliaBucket(): ModeBucket {
  return {
    profile: clone(DEFAULT_SEPOLIA_PROFILE),
    customers: [],
    invoices: [],
    paymentLinks: [],
    transactions: [],
    refunds: [],
    notifications: [],
  };
}
