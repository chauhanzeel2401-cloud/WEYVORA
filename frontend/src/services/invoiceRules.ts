/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Invoice, InvoiceStatus } from '../types/index.ts';

/**
 * Validates allowed state transitions for invoices.
 */
export function canTransitionInvoice(current: InvoiceStatus, target: InvoiceStatus): boolean {
  if (current === target) return true;

  switch (current) {
    case 'draft':
      return target === 'unpaid' || target === 'cancelled';
    case 'unpaid':
      return target === 'payment_pending' || target === 'paid' || target === 'cancelled' || target === 'overdue';
    case 'overdue':
      return target === 'payment_pending' || target === 'paid' || target === 'cancelled';
    case 'payment_pending':
      return target === 'paid' || target === 'unpaid' || target === 'cancelled';
    case 'paid':
      // Once settled, cannot revert to unpaid/cancelled directly
      return false;
    case 'cancelled':
    case 'expired':
      return false;
    default:
      return false;
  }
}

/**
 * Checks if an invoice is overdue based on current date
 */
export function checkIsOverdue(dueDate: string, currentStatus: InvoiceStatus, nowMs = Date.now()): boolean {
  if (currentStatus === 'paid' || currentStatus === 'cancelled' || currentStatus === 'expired') {
    return false;
  }
  const due = new Date(dueDate).getTime();
  return !isNaN(due) && due < nowMs;
}

/**
 * Validates line items sum matches total invoice amount
 */
export function calculateLineItemsTotal(items: { quantity: number; unitPrice: number }[]): number {
  const sum = items.reduce((acc, item) => {
    return acc + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
  }, 0);
  return Math.round(sum * 100) / 100;
}
