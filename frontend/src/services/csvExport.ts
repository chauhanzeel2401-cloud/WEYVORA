/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Invoice, PaymentRecord, Customer, RefundRecord } from '../types/index.ts';

function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportInvoicesToCsv(invoices: Invoice[]): void {
  const headers = ['Invoice ID', 'Customer', 'Email', 'Description', 'Amount', 'Token', 'Status', 'Due Date', 'Created Date', 'Payment Hash', 'Payment Mode'];
  const rows = invoices.map((inv) => [
    `"${inv.id}"`,
    `"${inv.customerName}"`,
    `"${inv.customerEmail}"`,
    `"${inv.description.replace(/"/g, '""')}"`,
    inv.amount,
    inv.tokenSymbol,
    inv.status,
    inv.dueDate,
    inv.createdAt,
    `"${inv.paymentHash || ''}"`,
    inv.paymentMode,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCsv(`weyvora_invoices_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

export function exportTransactionsToCsv(transactions: PaymentRecord[]): void {
  const headers = ['Tx ID', 'Invoice ID', 'Customer', 'Amount', 'Token', 'Payer Address', 'Recipient Address', 'Tx Hash', 'Status', 'Mode', 'Submitted At', 'Confirmed At', 'Refunded Amount'];
  const rows = transactions.map((tx) => [
    `"${tx.id}"`,
    `"${tx.invoiceId}"`,
    `"${tx.customerName}"`,
    tx.amount,
    tx.tokenSymbol,
    `"${tx.payerAddress}"`,
    `"${tx.recipientAddress}"`,
    `"${tx.transactionHash}"`,
    tx.status,
    tx.mode,
    tx.submittedAt,
    `"${tx.confirmedAt || ''}"`,
    tx.refundedAmount,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCsv(`weyvora_transactions_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

export function exportRefundsToCsv(refunds: RefundRecord[]): void {
  const headers = ['Refund ID', 'Payment ID', 'Invoice ID', 'Amount', 'Token', 'Reason', 'Status', 'Tx Hash', 'Mode', 'Requested At'];
  const rows = refunds.map((ref) => [
    `"${ref.id}"`,
    `"${ref.paymentId}"`,
    `"${ref.invoiceId}"`,
    ref.amount,
    ref.tokenSymbol,
    `"${ref.reason.replace(/"/g, '""')}"`,
    ref.status,
    `"${ref.transactionHash || ''}"`,
    ref.mode,
    ref.requestedAt,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCsv(`weyvora_refunds_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

export function exportCustomersToCsv(customers: Customer[]): void {
  const headers = ['Customer ID', 'Name', 'Email', 'Company', 'Total Invoiced', 'Total Paid', 'Outstanding', 'Invoice Count', 'Created At'];
  const rows = customers.map((c) => [
    `"${c.id}"`,
    `"${c.name}"`,
    `"${c.email}"`,
    `"${c.company || ''}"`,
    c.totalInvoiced,
    c.totalPaid,
    c.outstanding,
    c.invoiceCount,
    c.createdAt,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadCsv(`weyvora_customers_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}
