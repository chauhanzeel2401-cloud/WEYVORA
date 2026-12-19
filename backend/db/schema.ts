/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface StoredInvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface StoredCustomToken {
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

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const merchantProfiles = pgTable(
  'merchant_profiles',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    ownerUid: text('owner_uid').references(() => users.uid, { onDelete: 'set null' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    category: text('category').notNull(),
    displayCurrency: text('display_currency').notNull(),
    preferredToken: text('preferred_token').notNull(),
    settlementAddress: text('settlement_address').notNull(),
    acceptedChainIdsJson: jsonb('accepted_chain_ids_json')
      .$type<number[]>()
      .notNull()
      .default([11155111]),
    acceptedTokenIdsJson: jsonb('accepted_token_ids_json')
      .$type<string[]>()
      .notNull()
      .default([
        'sepolia:usdt-tether',
        'sepolia:usdt-aave',
        'sepolia:usdc-circle',
        'sepolia:dai-aave',
        'sepolia:eth-native',
      ]),
    customTokensJson: jsonb('custom_tokens_json')
      .$type<StoredCustomToken[]>()
      .notNull()
      .default([]),
    defaultChainId: integer('default_chain_id').notNull().default(11155111),
    defaultTokenId: text('default_token_id').notNull().default('sepolia:usdc-circle'),
    testnetMode: boolean('testnet_mode').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('idx_merchant_profiles_mode').on(table.mode),
    index('idx_merchant_profiles_owner_uid').on(table.ownerUid),
  ]
);

export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    company: text('company'),
    totalInvoiced: doublePrecision('total_invoiced').notNull().default(0),
    totalPaid: doublePrecision('total_paid').notNull().default(0),
    outstanding: doublePrecision('outstanding').notNull().default(0),
    invoiceCount: integer('invoice_count').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_customers_mode').on(table.mode)]
);

export const invoices = pgTable(
  'invoices',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    businessId: text('business_id')
      .notNull()
      .references(() => merchantProfiles.id, { onDelete: 'restrict' }),
    merchantName: text('merchant_name'),
    recipientAddress: text('recipient_address'),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    description: text('description').notNull(),
    amount: doublePrecision('amount').notNull(),
    tokenSymbol: text('token_symbol').notNull(),
    tokenAddress: text('token_address').notNull(),
    tokenId: text('token_id'),
    tokenDecimals: integer('token_decimals'),
    tokenVerificationStatus: text('token_verification_status'),
    acceptedTokenIdsJson: jsonb('accepted_token_ids_json')
      .$type<string[]>()
      .notNull()
      .default([]),
    chainId: integer('chain_id'),
    network: text('network'),
    status: text('status').notNull(),
    lineItemsJson: jsonb('line_items_json').$type<StoredInvoiceLineItem[]>().notNull().default([]),
    notes: text('notes'),
    dueDate: text('due_date').notNull(),
    createdAt: text('created_at').notNull(),
    paidAt: text('paid_at'),
    paymentHash: text('payment_hash'),
    paymentMode: text('payment_mode').notNull(),
  },
  (table) => [
    index('idx_invoices_mode').on(table.mode),
    index('idx_invoices_business_id').on(table.businessId),
    index('idx_invoices_customer_id').on(table.customerId),
  ]
);

export const paymentLinks = pgTable(
  'payment_links',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    amount: doublePrecision('amount').notNull(),
    allowCustomAmount: boolean('allow_custom_amount').notNull(),
    tokenSymbol: text('token_symbol').notNull(),
    invoiceId: text('invoice_id'),
    customerId: text('customer_id'),
    expiresAt: text('expires_at'),
    isActive: boolean('is_active').notNull(),
    timesUsed: integer('times_used').notNull().default(0),
    totalCollected: doublePrecision('total_collected').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_payment_links_mode').on(table.mode)]
);

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    // Intentionally no FK to invoices(id) because payment link settlements store PLK-* IDs here.
    invoiceId: text('invoice_id').notNull(),
    customerName: text('customer_name').notNull(),
    amount: doublePrecision('amount').notNull(),
    tokenSymbol: text('token_symbol').notNull(),
    tokenAddress: text('token_address').notNull(),
    payerAddress: text('payer_address').notNull(),
    recipientAddress: text('recipient_address').notNull(),
    chainId: integer('chain_id').notNull(),
    transactionHash: text('transaction_hash').notNull(),
    status: text('status').notNull(),
    paymentMode: text('payment_mode').notNull(),
    submittedAt: text('submitted_at').notNull(),
    confirmedAt: text('confirmed_at'),
    blockNumber: integer('block_number'),
    refundedAmount: doublePrecision('refunded_amount').notNull().default(0),
  },
  (table) => [
    index('idx_transactions_mode').on(table.mode),
    index('idx_transactions_invoice_id').on(table.invoiceId),
  ]
);

export const refunds = pgTable(
  'refunds',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    paymentId: text('payment_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'restrict' }),
    invoiceId: text('invoice_id').notNull(),
    amount: doublePrecision('amount').notNull(),
    tokenSymbol: text('token_symbol').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull(),
    transactionHash: text('transaction_hash'),
    paymentMode: text('payment_mode').notNull(),
    requestedAt: text('requested_at').notNull(),
    completedAt: text('completed_at'),
  },
  (table) => [
    index('idx_refunds_mode').on(table.mode),
    index('idx_refunds_payment_id').on(table.paymentId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    mode: text('mode').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    timestamp: text('timestamp').notNull(),
    read: boolean('read').notNull().default(false),
    type: text('type').notNull(),
  },
  (table) => [index('idx_notifications_mode').on(table.mode)]
);
