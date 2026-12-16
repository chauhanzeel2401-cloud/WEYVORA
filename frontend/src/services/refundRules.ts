/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PaymentRecord } from '../types/index.ts';

export interface RefundValidationResult {
  eligible: boolean;
  maxRefundable: number;
  error?: string;
}

/**
 * Validates whether a payment can be refunded and calculates remaining refundable allowance.
 */
export function validateRefundEligibility(
  payment: PaymentRecord,
  requestedAmount: number
): RefundValidationResult {
  if (payment.status !== 'confirmed') {
    return {
      eligible: false,
      maxRefundable: 0,
      error: 'Only confirmed payments can be refunded.',
    };
  }

  const alreadyRefunded = payment.refundedAmount || 0;
  const maxRefundable = Math.max(0, Math.round((payment.amount - alreadyRefunded) * 100) / 100);

  if (maxRefundable <= 0) {
    return {
      eligible: false,
      maxRefundable: 0,
      error: 'This payment has already been refunded in full.',
    };
  }

  if (requestedAmount <= 0) {
    return {
      eligible: false,
      maxRefundable,
      error: 'Refund amount must be greater than zero.',
    };
  }

  if (requestedAmount > maxRefundable) {
    return {
      eligible: false,
      maxRefundable,
      error: `Requested refund of ${requestedAmount} exceeds maximum refundable balance of ${maxRefundable}.`,
    };
  }

  return {
    eligible: true,
    maxRefundable,
  };
}
