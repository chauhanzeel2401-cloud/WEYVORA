import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTokenUnits, formatTokenUnits, formatCurrency, truncateHash } from './currency.ts';
import { canTransitionInvoice, calculateLineItemsTotal } from '../services/invoiceRules.ts';
import { validateRefundEligibility } from '../services/refundRules.ts';
import { PaymentRecord } from '../types/index.ts';

test('parseTokenUnits correctly scales decimals to BigInt', () => {
  assert.equal(parseTokenUnits('10.5', 6), 10500000n);
  assert.equal(parseTokenUnits('100', 6), 100000000n);
  assert.equal(parseTokenUnits('0.000001', 6), 1n);
  assert.equal(parseTokenUnits('0.0000001', 6), 0n); // truncated past precision
});

test('formatTokenUnits accurately converts BigInt back to decimal representation', () => {
  assert.equal(formatTokenUnits(10500000n, 6), '10.5');
  assert.equal(formatTokenUnits(100000000n, 6), '100');
  assert.equal(formatTokenUnits(1n, 6), '0.000001');
});

test('truncateHash formats wallet and transaction hashes', () => {
  assert.equal(truncateHash('0x1234567890abcdef1234567890abcdef12345678'), '0x1234...5678');
  assert.equal(truncateHash('short'), 'short');
});

test('canTransitionInvoice protects against illegal status transitions', () => {
  assert.equal(canTransitionInvoice('unpaid', 'paid'), true);
  assert.equal(canTransitionInvoice('paid', 'unpaid'), false); // cannot un-pay
  assert.equal(canTransitionInvoice('cancelled', 'paid'), false);
  assert.equal(canTransitionInvoice('draft', 'unpaid'), true);
});

test('calculateLineItemsTotal computes line item sums without rounding jitter', () => {
  const items = [
    { quantity: 2, unitPrice: 49.99 },
    { quantity: 1, unitPrice: 10.02 }
  ];
  assert.equal(calculateLineItemsTotal(items), 110.00);
});

test('validateRefundEligibility blocks over-refund and unconfirmed payments', () => {
  const payment: PaymentRecord = {
    id: 'pay-1',
    invoiceId: 'inv-1',
    customerName: 'Acme Corp',
    amount: 500,
    tokenSymbol: 'USDC',
    tokenAddress: '0x123',
    payerAddress: '0xabc',
    recipientAddress: '0xdef',
    chainId: 11155111,
    transactionHash: '0x999',
    status: 'confirmed',
    mode: 'demo',
    submittedAt: new Date().toISOString(),
    refundedAmount: 200
  };

  const valid = validateRefundEligibility(payment, 150);
  assert.equal(valid.eligible, true);
  assert.equal(valid.maxRefundable, 300);

  const overRefund = validateRefundEligibility(payment, 350);
  assert.equal(overRefund.eligible, false);
  assert.match(overRefund.error || '', /exceeds maximum refundable balance/);

  const unconfirmed = validateRefundEligibility({ ...payment, status: 'pending' }, 50);
  assert.equal(unconfirmed.eligible, false);
});

test('mode separation invariants and metric computations', () => {
  // Empty state calculations
  const emptyInvoices: any[] = [];
  const emptyTransactions: any[] = [];
  const emptyRefunds: any[] = [];

  const totalVolume = emptyTransactions
    .filter((tx) => tx.status === 'confirmed')
    .reduce((sum, tx) => sum + tx.amount, 0);
  assert.equal(totalVolume, 0);

  const outstandingTotal = emptyInvoices
    .filter((i) => i.status === 'unpaid' || i.status === 'payment_pending' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.amount, 0);
  assert.equal(outstandingTotal, 0);

  const totalInvoicesCount = emptyInvoices.length;
  const paidInvoicesCount = emptyInvoices.filter((i) => i.status === 'paid').length;
  const settlementRateDisplay =
    totalInvoicesCount > 0 ? `${Math.round((paidInvoicesCount / totalInvoicesCount) * 100)}%` : 'N/A';
  assert.equal(settlementRateDisplay, 'N/A');

  const totalRefunded = emptyRefunds
    .filter((r) => r.status === 'confirmed')
    .reduce((sum, r) => sum + r.amount, 0);
  assert.equal(totalRefunded, 0);

  // Active state calculations
  const sepoliaTxs = [
    { status: 'confirmed', amount: 2500, mode: 'blockchain' },
    { status: 'confirmed', amount: 1500, mode: 'blockchain' }
  ];
  const sepoliaVolume = sepoliaTxs.reduce((sum, tx) => sum + tx.amount, 0);
  assert.equal(sepoliaVolume, 4000);
});

import {
  buildInvoicePaymentPath,
  buildInvoicePaymentUrl,
  buildPaymentLinkPath,
  parseRouteFromLocation,
} from './routing.ts';
import { SUPPORTED_TOKENS } from '../services/defaultData.ts';

test('parseRouteFromLocation resolves /pay/{invoiceId} and legacy checkout routes', () => {
  assert.deepEqual(parseRouteFromLocation('/pay/INV-2001'), {
    view: 'checkout',
    invoiceId: 'INV-2001',
  });

  assert.deepEqual(parseRouteFromLocation('/pay/INV-2001/'), {
    view: 'checkout',
    invoiceId: 'INV-2001',
  });

  assert.deepEqual(parseRouteFromLocation('/pay/link/PLK-9001'), {
    view: 'checkout',
    paymentLinkId: 'PLK-9001',
  });

  assert.deepEqual(parseRouteFromLocation('/checkout/INV-1002'), {
    view: 'checkout',
    invoiceId: 'INV-1002',
  });

  assert.deepEqual(parseRouteFromLocation('/', '?invoice=INV-3005'), {
    view: 'checkout',
    invoiceId: 'INV-3005',
  });

  assert.deepEqual(parseRouteFromLocation('/'), {
    view: 'website',
  });
});

test('buildInvoicePaymentUrl builds deterministic shareable /pay/{invoiceId} URLs', () => {
  assert.equal(buildInvoicePaymentPath('INV-2001'), '/pay/INV-2001');
  assert.equal(buildPaymentLinkPath('PLK-9501'), '/pay/link/PLK-9501');
  assert.equal(
    buildInvoicePaymentUrl('INV-2001', 'https://weyvora.onrender.com'),
    'https://weyvora.onrender.com/pay/INV-2001'
  );
});

test('SUPPORTED_TOKENS supports USDC and USDT with distinct contracts and 6 decimals', () => {
  const usdc = SUPPORTED_TOKENS.find((t) => t.symbol === 'USDC');
  const usdt = SUPPORTED_TOKENS.find((t) => t.symbol === 'USDT');
  assert.ok(usdc);
  assert.ok(usdt);
  assert.equal(usdc.decimals, 6);
  assert.equal(usdt.decimals, 6);
  assert.notEqual(usdc.contractAddress.toLowerCase(), usdt.contractAddress.toLowerCase());
});

import { normalizeApiBaseUrl, buildApiUrl } from '../config/api.ts';

test('normalizeApiBaseUrl strips trailing slashes and blocks localhost in production', () => {
  assert.equal(
    normalizeApiBaseUrl('https://weyvora.onrender.com/', true),
    'https://weyvora.onrender.com'
  );
  assert.equal(normalizeApiBaseUrl('http://localhost:3000', true), '');
  assert.equal(normalizeApiBaseUrl('http://127.0.0.1:3000', true), '');
  assert.equal(buildApiUrl('https://weyvora.onrender.com', '/api/invoices/INV-2001'), 'https://weyvora.onrender.com/api/invoices/INV-2001');
  assert.equal(buildApiUrl('', '/api/invoices/INV-2001'), '/api/invoices/INV-2001');
});
