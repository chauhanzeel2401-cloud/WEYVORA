/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  Search,
  FileDown,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  DollarSign,
} from 'lucide-react';
import { RefundRecord, PaymentRecord } from '../../types/index.ts';
import { weyvoraStorage } from '../../services/storage.ts';
import { findRegistryTokenByAddress, getNetworkByChainId } from '../../config/tokenRegistry.ts';
import { weyvoraWallet } from '../../services/walletService.ts';
import { validateRefundEligibility } from '../../services/refundRules.ts';
import { formatCurrency, formatTokenAmount, truncateHash } from '../../utils/currency.ts';
import { exportRefundsToCsv } from '../../services/csvExport.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { Modal } from '../common/Modal.tsx';

interface RefundsViewProps {
  appMode?: 'demo' | 'sepolia';
  initialPaymentId?: string | null;
}

export const RefundsView: React.FC<RefundsViewProps> = ({
  appMode: propAppMode,
  initialPaymentId,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [refunds, setRefunds] = useState<RefundRecord[]>(weyvoraStorage.getRefunds(activeMode));
  const [transactions, setTransactions] = useState<PaymentRecord[]>(
    weyvoraStorage.getTransactions(activeMode)
  );
  const [isProcessModalOpen, setIsProcessModalOpen] = useState(Boolean(initialPaymentId));
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(initialPaymentId || '');
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [refundReason, setRefundReason] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setRefunds(weyvoraStorage.getRefunds(currentMode));
    setTransactions(weyvoraStorage.getTransactions(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  const eligiblePayments = transactions.filter((tx) => {
    const val = validateRefundEligibility(tx, 0.01);
    return val.eligible;
  });

  const selectedPayment = transactions.find((t) => t.id === selectedPaymentId);
  const validation = selectedPayment
    ? validateRefundEligibility(selectedPayment, parseFloat(refundAmount) || 0)
    : null;

  const handleOpenRefundModal = (paymentId?: string) => {
    if (paymentId) {
      setSelectedPaymentId(paymentId);
      const target = transactions.find((t) => t.id === paymentId);
      if (target) {
        const remaining = target.amount - (target.refundedAmount || 0);
        setRefundAmount(remaining.toString());
      }
    } else if (eligiblePayments.length > 0) {
      setSelectedPaymentId(eligiblePayments[0].id);
      const remaining = eligiblePayments[0].amount - (eligiblePayments[0].refundedAmount || 0);
      setRefundAmount(remaining.toString());
    }
    setRefundReason('');
    setFormError(null);
    setIsProcessModalOpen(true);
  };

  const handleExecuteRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayment) {
      setFormError('Please select a payment transaction.');
      return;
    }
    const amountNum = parseFloat(refundAmount);
    if (!amountNum || amountNum <= 0) {
      setFormError('Please enter a valid refund amount.');
      return;
    }

    const check = validateRefundEligibility(selectedPayment, amountNum);
    if (!check.eligible) {
      setFormError(check.error || 'Refund not permitted.');
      return;
    }

    setIsSubmitting(true);
    let confirmedHash: string | undefined = undefined;

    if (selectedPayment.mode === 'blockchain') {
      const walletState = weyvoraWallet.getState();
      if (!walletState.isConnected) {
        const res = await weyvoraWallet.connect();
        if (!res.isConnected) {
          setFormError('Please connect your MetaMask wallet to broadcast refund on Sepolia.');
          setIsSubmitting(false);
          return;
        }
      }
      const targetChainId = selectedPayment.chainId || 11155111;
      const targetNetwork = getNetworkByChainId(targetChainId);
      const currentWallet = weyvoraWallet.getState();
      if (currentWallet.chainId !== targetChainId) {
        const switched = await weyvoraWallet.switchNetwork(targetChainId);
        if (!switched) {
          setFormError(
            `Please switch MetaMask network to ${targetNetwork?.name || `Chain ${targetChainId}`}.`
          );
          setIsSubmitting(false);
          return;
        }
      }

      const merchantCustomTokens = weyvoraStorage.getProfile('sepolia').customTokens || [];
      const tokenConfig = findRegistryTokenByAddress(
        targetChainId,
        selectedPayment.tokenAddress,
        merchantCustomTokens
      );
      const txRes = await weyvoraWallet.submitSepoliaPayment(
        selectedPayment.payerAddress,
        amountNum.toString(),
        selectedPayment.tokenAddress,
        tokenConfig?.decimals ?? 6,
        targetChainId
      );

      if (!txRes.success || !txRes.txHash) {
        setFormError(txRes.error || 'On-chain refund rejected or failed.');
        setIsSubmitting(false);
        return;
      }
      confirmedHash = txRes.txHash;
    } else {
      await new Promise((r) => setTimeout(r, 800));
    }

    const result = weyvoraStorage.processRefund(
      selectedPayment.id,
      amountNum,
      refundReason.trim() || 'Merchant-authorized refund',
      selectedPayment.mode,
      confirmedHash
    );

    setIsSubmitting(false);

    if (result) {
      reloadData();
      setIsProcessModalOpen(false);
      setSelectedPaymentId('');
      setRefundAmount('');
      setRefundReason('');
    } else {
      setFormError('Refund processing failed.');
    }
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#171717]">
        <div>
          <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
            Refund Management & Escrow Reconciliation
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Process full or partial merchant refunds with cryptographic authorization and anti-double-spend guards.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => exportRefundsToCsv(refunds)}
            className="px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:text-neutral-100 bg-[#171717] border border-[#171717] rounded flex items-center gap-1.5 transition-colors shrink-0"
          >
            <FileDown size={14} />
            <span>Export Refunds CSV</span>
          </button>

          <button
            onClick={() => handleOpenRefundModal()}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <RotateCcw size={14} />
            <span>Process Refund</span>
          </button>
        </div>
      </div>

      {/* Security Architecture Notice (Prompt 16 requirement) */}
      <div className="p-4 rounded-xl bg-[#171717] border border-[#171717] flex items-start gap-3">
        <ShieldAlert size={18} className="text-[#A31C18] shrink-0 mt-0.5" />
        <div className="text-xs text-neutral-300 space-y-1">
          <p className="font-semibold text-neutral-100">
            Cryptographic Refund Architecture Notice
          </p>
          <p className="text-neutral-400 leading-relaxed">
            In Ethereum architecture, a refund is a separate blockchain transaction returning ERC-20 tokens or ETH to the payer. Transactions are immutable and cannot be rolled back; WEYVORA validates that cumulative refunds never exceed the original settled sum.
          </p>
        </div>
      </div>

      {/* Refunds History Table */}
      <div className="bg-[#171717] border border-[#171717] rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-[#06110C] flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-200">
            Refunds Audit Ledger
          </h2>
          <span className="text-xs font-mono text-neutral-400">{refunds.length} Recorded</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#06110C] text-neutral-400 font-mono text-[11px]">
                <th className="py-3 px-4">REFUND ID</th>
                <th className="py-3 px-4">INVOICE ID</th>
                <th className="py-3 px-4">ORIGINAL PAYMENT</th>
                <th className="py-3 px-4">REFUNDED AMOUNT</th>
                <th className="py-3 px-4">REASON</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">TX HASH</th>
                <th className="py-3 px-4 text-right">DATE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#06110C] font-mono">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-neutral-400 font-sans">
                    <p className="text-sm font-semibold text-neutral-300">No refunds found.</p>
                  </td>
                </tr>
              ) : (
                refunds.map((ref) => (
                  <tr key={ref.id} className="hover:bg-[#06110C]/60 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-neutral-200">{ref.id}</td>
                    <td className="py-3.5 px-4 text-neutral-300">{ref.invoiceId}</td>
                    <td className="py-3.5 px-4 text-neutral-400">{ref.paymentId}</td>
                    <td className="py-3.5 px-4 font-bold text-neutral-100 tabular-nums">
                      {formatTokenAmount(ref.amount, ref.tokenSymbol)}
                    </td>
                    <td className="py-3.5 px-4 font-sans text-neutral-300 max-w-xs truncate">
                      {ref.reason}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={ref.status} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 text-neutral-400">
                      {ref.transactionHash ? truncateHash(ref.transactionHash) : 'Pending'}
                    </td>
                    <td className="py-3.5 px-4 text-right text-neutral-400">
                      {new Date(ref.requestedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Process Refund Modal */}
      {isProcessModalOpen && (
        <Modal
          isOpen={isProcessModalOpen}
          onClose={() => setIsProcessModalOpen(false)}
          title="Authorize & Issue Refund"
          subtitle="Select an eligible settled payment and specify refund amount"
          maxWidth="xl"
        >
          <form onSubmit={handleExecuteRefund} className="space-y-4 text-xs">
            {formError && (
              <div className="p-3 rounded bg-[#06110C] border border-[#A31C18]/50 flex items-center gap-2 text-[#A31C18]">
                <AlertCircle size={15} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Select Target Payment */}
            <div>
              <label className="block font-semibold text-neutral-300 mb-1">
                Select Settled Payment
              </label>
              <select
                value={selectedPaymentId}
                onChange={(e) => {
                  setSelectedPaymentId(e.target.value);
                  const p = transactions.find((t) => t.id === e.target.value);
                  if (p) {
                    const remaining = p.amount - (p.refundedAmount || 0);
                    setRefundAmount(remaining.toString());
                  }
                }}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18] font-mono"
              >
                {transactions
                  .filter((t) => t.status === 'confirmed')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.invoiceId} · {t.customerName} · {t.amount} {t.tokenSymbol} (Remaining: {t.amount - (t.refundedAmount || 0)})
                    </option>
                  ))}
              </select>
            </div>

            {selectedPayment && (
              <div className="p-3 rounded bg-[#06110C] border border-[#171717] font-mono space-y-1">
                <div className="flex justify-between">
                  <span className="text-neutral-400">Total Settled:</span>
                  <span className="text-neutral-100">{selectedPayment.amount} {selectedPayment.tokenSymbol}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Already Refunded:</span>
                  <span className="text-neutral-100">{selectedPayment.refundedAmount || 0} {selectedPayment.tokenSymbol}</span>
                </div>
                <div className="flex justify-between border-t border-[#171717] pt-1 font-bold">
                  <span className="text-neutral-300">Max Refundable:</span>
                  <span className="text-neutral-100">
                    {selectedPayment.amount - (selectedPayment.refundedAmount || 0)} {selectedPayment.tokenSymbol}
                  </span>
                </div>
              </div>
            )}

            {/* Refund Amount */}
            <div>
              <label className="block font-semibold text-neutral-300 mb-1">
                Refund Amount ({selectedPayment?.tokenSymbol || 'USDC'})
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="flex-1 bg-[#06110C] border border-[#171717] rounded px-3 py-2 font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (selectedPayment) {
                      setRefundAmount((selectedPayment.amount - (selectedPayment.refundedAmount || 0)).toString());
                    }
                  }}
                  className="px-3 py-2 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 font-mono text-[11px]"
                >
                  Full Balance
                </button>
              </div>
            </div>

            {/* Reason */}
            <div>
              <label className="block font-semibold text-neutral-300 mb-1">
                Audit Reason for Refund
              </label>
              <textarea
                rows={2}
                required
                placeholder="e.g. SLA credit for scheduled maintenance or duplicate test deposit"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#06110C]">
              <button
                type="button"
                onClick={() => setIsProcessModalOpen(false)}
                className="px-4 py-2 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 font-mono"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 font-bold uppercase tracking-wider shadow-md disabled:opacity-50"
              >
                {isSubmitting ? 'Transacting...' : 'Authorize Refund'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
