/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  boolean,
  doublePrecision,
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

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const merchantProfiles = pgTable('merchant_profiles', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
  ownerUid: text('owner_uid'),
  name: text('name').notNull(),
  email: text('email').notNull(),
  category: text('category').notNull(),
  displayCurrency: text('display_currency').notNull(),
  preferredToken: text('preferred_token').notNull(),
  settlementAddress: text('settlement_address').notNull(),
  testnetMode: boolean('testnet_mode').notNull(),
  createdAt: text('created_at').notNull(),
});

export const customers = pgTable('customers', {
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
});

export const invoices = pgTable('invoices', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
  businessId: text('business_id').notNull(),
  merchantName: text('merchant_name'),
  recipientAddress: text('recipient_address'),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  description: text('description').notNull(),
  amount: doublePrecision('amount').notNull(),
  tokenSymbol: text('token_symbol').notNull(),
  tokenAddress: text('token_address').notNull(),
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
});

export const paymentLinks = pgTable('payment_links', {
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
});

export const transactions = pgTable('transactions', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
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
});

export const refunds = pgTable('refunds', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
  paymentId: text('payment_id').notNull(),
  invoiceId: text('invoice_id').notNull(),
  amount: doublePrecision('amount').notNull(),
  tokenSymbol: text('token_symbol').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull(),
  transactionHash: text('transaction_hash'),
  paymentMode: text('payment_mode').notNull(),
  requestedAt: text('requested_at').notNull(),
  completedAt: text('completed_at'),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  timestamp: text('timestamp').notNull(),
  read: boolean('read').notNull().default(false),
  type: text('type').notNull(),
});
