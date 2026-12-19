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
    // SUCCESS / PAID / CONFIRMED — Coastal Teal Blue
    case 'paid':
    case 'confirmed':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded-md border border-[#1686A8]/50 bg-[#1686A8]/18 backdrop-blur-md text-[#E6F6FB] ${padClass} ${className}`}
        >
          <span className="flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#1686A8] text-white">
            <Check size={iconSize - 2} strokeWidth={2.5} />
          </span>
          <span className="capitalize">{status === 'paid' ? 'Paid' : 'Confirmed'}</span>
        </span>
      );

    // FAILED / CANCELLED / EXPIRED / OVERDUE — Classic Crimson Red
    case 'failed':
    case 'cancelled':
    case 'expired':
    case 'overdue':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded-md border border-[#D71927]/50 bg-[#D71927]/16 backdrop-blur-md text-[#FFDCE0] ${padClass} ${className}`}
        >
          {status === 'overdue' ? (
            <AlertTriangle size={iconSize} strokeWidth={2} className="text-[#D71927]" />
          ) : status === 'cancelled' || status === 'expired' ? (
            <Ban size={iconSize} strokeWidth={2} className="text-[#D71927]" />
          ) : (
            <X size={iconSize} strokeWidth={2.5} className="text-[#D71927]" />
          )}
          <span className="capitalize">{status.replace('_', ' ')}</span>
        </span>
      );

    // PENDING / VERIFYING / SUBMITTED / PAYMENT_PENDING / REQUESTED — Warm Cocoa Brown
    case 'payment_pending':
    case 'pending':
    case 'submitted':
    case 'verifying':
    case 'requested':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded-md border border-[#8B5A3C]/55 bg-[#8B5A3C]/22 backdrop-blur-md text-[#F4E6DC] ${padClass} ${className}`}
        >
          <span className="w-2 h-2 rounded-full border border-[#F4E6DC] border-t-transparent animate-spin" />
          <span className="capitalize">{status.replace('_', ' ')}</span>
        </span>
      );

    // UNPAID / DRAFT — Frosted neutral glass
    case 'unpaid':
    case 'draft':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-medium rounded-md border border-white/15 bg-white/[0.07] backdrop-blur-md text-[#CDE0E8] ${padClass} ${className}`}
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
