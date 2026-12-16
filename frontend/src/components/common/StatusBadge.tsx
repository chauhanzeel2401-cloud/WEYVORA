/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Check, X, Clock, AlertTriangle, FileText, Ban } from 'lucide-react';
import { InvoiceStatus, PaymentStatus, RefundStatus } from '../../types/index.ts';

interface StatusBadgeProps {
  status: InvoiceStatus | PaymentStatus | RefundStatus;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md', className = '' }) => {
  const isSmall = size === 'sm';
  const padClass = isSmall ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  const iconSize = isSmall ? 12 : 14;

  switch (status) {
    // SUCCESS / PAID / CONFIRMED
    case 'paid':
    case 'confirmed':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded border border-[#171717] bg-[#06110C] text-neutral-200 ${padClass} ${className}`}
        >
          <span className="flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#171717] text-neutral-200">
            <Check size={iconSize - 2} strokeWidth={2.5} />
          </span>
          <span className="capitalize">{status === 'paid' ? 'Paid' : 'Confirmed'}</span>
        </span>
      );

    // FAILED / CANCELLED / EXPIRED / OVERDUE
    case 'failed':
    case 'cancelled':
    case 'expired':
    case 'overdue':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded border border-[#A31C18]/40 bg-[#171717] text-[#A31C18] ${padClass} ${className}`}
        >
          {status === 'overdue' ? (
            <AlertTriangle size={iconSize} strokeWidth={2} />
          ) : status === 'cancelled' || status === 'expired' ? (
            <Ban size={iconSize} strokeWidth={2} />
          ) : (
            <X size={iconSize} strokeWidth={2.5} />
          )}
          <span className="capitalize">{status.replace('_', ' ')}</span>
        </span>
      );

    // PENDING / VERIFYING / SUBMITTED / PAYMENT_PENDING / REQUESTED
    case 'payment_pending':
    case 'pending':
    case 'submitted':
    case 'verifying':
    case 'requested':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded border border-[#171717] bg-[#171717]/80 text-neutral-300 ${padClass} ${className}`}
        >
          <span className="w-2 h-2 rounded-full border border-neutral-400 border-t-transparent animate-spin" />
          <span className="capitalize">{status.replace('_', ' ')}</span>
        </span>
      );

    // UNPAID / DRAFT
    case 'unpaid':
    case 'draft':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded border border-[#171717] bg-[#171717] text-neutral-400 ${padClass} ${className}`}
        >
          {status === 'draft' ? (
            <FileText size={iconSize} strokeWidth={1.8} />
          ) : (
            <Clock size={iconSize} strokeWidth={1.8} />
          )}
          <span className="capitalize">{status}</span>
        </span>
      );
  }
};
