/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  CreditCard,
  Clock,
  RotateCcw,
  Plus,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  BarChart3,
} from 'lucide-react';
import { weyvoraStorage } from '../../services/storage.ts';
import { formatCurrency, formatTokenAmount, truncateHash } from '../../utils/currency.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';

interface OverviewViewProps {
  appMode?: 'demo' | 'sepolia';
  onNavigate: (tab: string) => void;
  onOpenCreateInvoice: () => void;
  onOpenCheckout: (invoiceId: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  appMode: propAppMode,
  onNavigate,
  onOpenCreateInvoice,
  onOpenCheckout,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [invoices, setInvoices] = useState(weyvoraStorage.getInvoices(activeMode));
  const [transactions, setTransactions] = useState(weyvoraStorage.getTransactions(activeMode));
  const [refunds, setRefunds] = useState(weyvoraStorage.getRefunds(activeMode));

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setInvoices(weyvoraStorage.getInvoices(currentMode));
    setTransactions(weyvoraStorage.getTransactions(currentMode));
    setRefunds(weyvoraStorage.getRefunds(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  // Compute live metrics dynamically from mode-isolated storage
  const totalVolume = transactions
    .filter((tx) => tx.status === 'confirmed')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const completedCount = transactions.filter((tx) => tx.status === 'confirmed').length;
  const pendingInvoices = invoices.filter(
    (i) => i.status === 'unpaid' || i.status === 'payment_pending'
  );
  const pendingCount = pendingInvoices.length;
  const outstandingTotal = invoices
    .filter((i) => i.status === 'unpaid' || i.status === 'payment_pending' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.amount, 0);

  const totalRefunded = refunds
    .filter((r) => r.status === 'confirmed')
    .reduce((sum, r) => sum + r.amount, 0);

  const totalInvoicesCount = invoices.length;
  const paidInvoicesCount = invoices.filter((i) => i.status === 'paid').length;
  const settlementRateDisplay =
    totalInvoicesCount > 0 ? `${Math.round((paidInvoicesCount / totalInvoicesCount) * 100)}%` : 'N/A';

  // Chart dataset:
  // In demo mode: use simulated velocity dataset.
  // In Sepolia mode: use genuine on-chain confirmed transactions.
  const chartData =
    activeMode === 'demo'
      ? [
          { label: 'Oct 01', amount: 12000 },
          { label: 'Oct 05', amount: 24000 },
          { label: 'Oct 10', amount: 9500 },
          { label: 'Oct 15', amount: 32000 },
          { label: 'Oct 20', amount: 14500 },
          { label: 'Oct 25', amount: 28000 },
          { label: 'Today', amount: totalVolume > 60000 ? 32000 : 18000 },
        ]
      : transactions
          .filter((tx) => tx.status === 'confirmed')
          .slice(0, 7)
          .map((tx) => ({
            label: new Date(tx.submittedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }),
            amount: tx.amount,
          }));

  const maxChartVal =
    chartData.length > 0 ? Math.max(...chartData.map((d) => d.amount), 100) : 100;

  return (
    <div className="space-y-8 text-left">
      {/* Top Welcome & Quick Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/12">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#F3F8FA] tracking-tight">
              Treasury & Settlement Overview
            </h1>
            <span
              className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wider ${
                activeMode === 'sepolia'
                  ? 'glass-tint-teal text-[#E6F6FB]'
                  : 'glass-tint-cocoa text-[#F4E6DC]'
              }`}
            >
              {activeMode === 'sepolia' ? 'Sepolia EVM Mode' : 'Demo Simulation'}
            </span>
          </div>
          <p className="text-xs text-[#CDE0E8]/75 mt-1">
            {activeMode === 'sepolia'
              ? 'Real-time verified Ethereum Sepolia testnet settlements and smart-contract receipts.'
              : 'Real-time stablecoin payment velocity, on-chain receipts, and outstanding obligations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Timeframe Filter Buttons */}
          <div className="flex items-center p-1 glass-inset rounded-lg">
            {(['today', '7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors uppercase cursor-pointer ${
                  dateRange === r
                    ? 'bg-[#1686A8]/35 text-[#F3F8FA] border border-[#1686A8]/55'
                    : 'text-[#CDE0E8]/70 hover:text-[#F3F8FA]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            onClick={onOpenCreateInvoice}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Volume */}
        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#CDE0E8]/80">Total Settled Volume</span>
            <CreditCard size={15} className="text-[#1686A8]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#F3F8FA] tracking-tight tabular-nums">
            {formatCurrency(totalVolume)}
          </div>
          <p className="text-[11px] text-[#CDE0E8]/70 font-mono">
            {completedCount} on-chain settlements
          </p>
        </div>

        {/* KPI 2: Outstanding Invoices */}
        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#CDE0E8]/80">Outstanding Invoices</span>
            <Clock size={15} className="text-[#8B5A3C]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#F3F8FA] tracking-tight tabular-nums">
            {formatCurrency(outstandingTotal)}
          </div>
          <p className="text-[11px] text-[#CDE0E8]/70 font-mono">
            {pendingCount} awaiting customer payment
          </p>
        </div>

        {/* KPI 3: Invoice Settlement Rate */}
        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#CDE0E8]/80">Settlement Rate</span>
            <TrendingUp size={15} className="text-[#1686A8]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#1686A8] tracking-tight tabular-nums">
            {settlementRateDisplay}
          </div>
          <p className="text-[11px] text-[#CDE0E8]/70 font-mono">
            {paidInvoicesCount} of {totalInvoicesCount} invoices paid
          </p>
        </div>

        {/* KPI 4: Total Refunded */}
        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#CDE0E8]/80">Refunds Issued</span>
            <RotateCcw size={15} className="text-[#D71927]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#F3F8FA] tracking-tight tabular-nums">
            {formatCurrency(totalRefunded)}
          </div>
          <p className="text-[11px] text-[#CDE0E8]/70 font-mono">
            {refunds.length} verified refund transactions
          </p>
        </div>
      </div>

      {/* Middle Section: Payment Activity Chart & Pending Settlements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 p-6 rounded-2xl glass-surface flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-sm font-bold text-[#F3F8FA]">Settlement Velocity Over Time</h2>
              <p className="text-xs text-[#CDE0E8]/72">
                {activeMode === 'sepolia'
                  ? 'Ethereum Sepolia confirmed on-chain transaction amounts'
                  : 'Aggregated daily transaction volume in stablecoins'}
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-md glass-inset text-[#E8F1F5]">
              {activeMode === 'sepolia' ? 'Sepolia EVM' : 'USDC / USDT Primary'}
            </span>
          </div>

          {activeMode === 'sepolia' && chartData.length === 0 ? (
            <div className="h-52 w-full flex flex-col items-center justify-center rounded-xl glass-inset text-[#CDE0E8]/75 p-6 text-center space-y-2">
              <BarChart3 size={32} className="text-[#1686A8] opacity-75" />
              <p className="text-sm font-semibold text-[#F3F8FA]">
                No transaction data available yet.
              </p>
              <p className="text-xs text-[#CDE0E8]/68 max-w-sm">
                Perform a verified payment transaction on Ethereum Sepolia to populate the settlement velocity graph.
              </p>
            </div>
          ) : (
            <div className="h-52 w-full flex items-end gap-3 pt-6 pb-2 px-2">
              {chartData.map((d, i) => {
                const heightPct = Math.max(12, Math.round((d.amount / maxChartVal) * 100));
                const isLatest = i === chartData.length - 1;
                return (
                  <div key={`${d.label}-${i}`} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="text-[10px] font-mono text-[#E8F1F5] opacity-0 group-hover:opacity-100 transition-opacity">
                      ${d.amount > 1000 ? `${(d.amount / 1000).toFixed(1)}k` : d.amount.toFixed(0)}
                    </div>
                    <div
                      className="w-full rounded-t-lg transition-all relative"
                      style={{
                        height: `${heightPct}%`,
                        background: isLatest
                          ? 'linear-gradient(180deg, rgba(22, 134, 168, 0.92) 0%, rgba(22, 134, 168, 0.28) 100%)'
                          : 'linear-gradient(180deg, rgba(139, 90, 60, 0.62) 0%, rgba(22, 134, 168, 0.22) 100%)',
                        borderTop: isLatest ? '2px solid #D71927' : '2px solid #1686A8',
                        borderLeft: '1px solid rgba(255, 255, 255, 0.14)',
                        borderRight: '1px solid rgba(255, 255, 255, 0.14)',
                      }}
                    />
                    <span className="text-[10px] font-mono text-[#CDE0E8]/72 truncate max-w-full">
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-[#CDE0E8]/72">
            <span>
              {activeMode === 'sepolia'
                ? 'Only verified Sepolia blockchain receipts reflected'
                : 'Chart reflects confirmed on-chain and simulated settlements'}
            </span>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-[#F3F8FA] hover:text-[#1686A8] flex items-center gap-1 font-semibold cursor-pointer"
            >
              <span>Detailed Breakdown</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Right: Unsettled Invoices Spotlight */}
        <div className="lg:col-span-4 p-6 rounded-2xl glass-surface flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="text-sm font-bold text-[#F3F8FA]">Pending Settlements</h2>
              <span className="text-[10px] font-mono text-[#8B5A3C]">{pendingCount} Active</span>
            </div>

            <div className="divide-y divide-white/10 mt-3">
              {pendingInvoices.length === 0 ? (
                <div className="py-8 text-center text-[#CDE0E8]/72 space-y-1">
                  <p className="text-xs font-semibold text-[#F3F8FA]">No pending settlements.</p>
                  <p className="text-[11px] text-[#CDE0E8]/65">
                    {activeMode === 'sepolia'
                      ? 'No outstanding Sepolia invoices awaiting payment.'
                      : 'All invoices have been paid or cancelled.'}
                  </p>
                </div>
              ) : (
                pendingInvoices.slice(0, 3).map((inv) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#F3F8FA]">{inv.customerName}</p>
                      <span className="text-[10px] font-mono text-[#CDE0E8]/70">
                        {inv.id} · Due {inv.dueDate}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold font-mono text-[#F3F8FA]">
                        {inv.amount} {inv.tokenSymbol}
                      </p>
                      <button
                        onClick={() => onOpenCheckout(inv.id)}
                        className="text-[11px] text-[#1686A8] hover:underline flex items-center gap-1 ml-auto font-medium mt-0.5 cursor-pointer"
                      >
                        <span>Checkout</span>
                        <ExternalLink size={10} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigate('invoices')}
            className="w-full mt-4 py-2.5 rounded-lg glass-btn-ghost text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>View All Invoices</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Recent On-Chain & Demo Transactions Table */}
      <div className="p-6 rounded-2xl glass-surface space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-bold text-[#F3F8FA]">Recent Transactions</h2>
            <p className="text-xs text-[#CDE0E8]/72">
              {activeMode === 'sepolia'
                ? 'Cryptographic receipts validated on Ethereum Sepolia testnet'
                : 'Latest cryptographic receipts and settlement validations'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="text-xs text-[#E8F1F5] hover:text-[#1686A8] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>Transaction Ledger</span>
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-white/10 text-[#CDE0E8]/70 font-mono text-[11px]">
                <th className="py-3 px-3">INVOICE / ID</th>
                <th className="py-3 px-3">PAYER / CUSTOMER</th>
                <th className="py-3 px-3">AMOUNT</th>
                <th className="py-3 px-3">TX HASH</th>
                <th className="py-3 px-3">STATUS</th>
                <th className="py-3 px-3">MODE</th>
                <th className="py-3 px-3 text-right">DATE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08] font-mono">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#CDE0E8]/75 font-sans">
                    <p className="text-sm font-semibold text-[#F3F8FA]">No transactions found.</p>
                    <p className="text-xs text-[#CDE0E8]/65 mt-1">
                      {activeMode === 'sepolia'
                        ? 'Confirmed Ethereum Sepolia transactions will appear here.'
                        : 'Simulate a payment to populate the ledger.'}
                    </p>
                  </td>
                </tr>
              ) : (
                transactions.slice(0, 5).map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/[0.05] transition-colors">
                    <td className="py-3 px-3 font-semibold text-[#F3F8FA]">{tx.invoiceId}</td>
                    <td className="py-3 px-3 font-sans text-[#E8F1F5]">{tx.customerName}</td>
                    <td className="py-3 px-3 font-bold text-[#F3F8FA] tabular-nums">
                      {formatTokenAmount(tx.amount, tx.tokenSymbol)}
                    </td>
                    <td className="py-3 px-3 text-[#CDE0E8]/75">
                      <span title={tx.transactionHash}>{truncateHash(tx.transactionHash)}</span>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={tx.status} size="sm" />
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md uppercase ${
                          tx.mode === 'blockchain'
                            ? 'glass-tint-teal text-[#E6F6FB]'
                            : 'glass-tint-cocoa text-[#F4E6DC]'
                        }`}
                      >
                        {tx.mode}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-[#CDE0E8]/72">
                      {new Date(tx.submittedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
