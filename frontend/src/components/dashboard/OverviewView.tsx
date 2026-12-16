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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#171717]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-neutral-100 tracking-tight">
              Treasury & Settlement Overview
            </h1>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                activeMode === 'sepolia'
                  ? 'bg-[#171717] text-[#A31C18] border border-[#A31C18]/40'
                  : 'bg-[#171717] text-neutral-400 border border-[#171717]'
              }`}
            >
              {activeMode === 'sepolia' ? 'Sepolia EVM Mode' : 'Demo Simulation'}
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            {activeMode === 'sepolia'
              ? 'Real-time verified Ethereum Sepolia testnet settlements and smart-contract receipts.'
              : 'Real-time stablecoin payment velocity, on-chain receipts, and outstanding obligations.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Timeframe Filter Buttons */}
          <div className="flex items-center p-1 bg-[#171717] rounded-lg border border-[#171717]">
            {(['today', '7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors uppercase ${
                  dateRange === r
                    ? 'bg-[#06110C] text-neutral-100 border border-[#171717]'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            onClick={onOpenCreateInvoice}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-2 shadow-md cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid (Zero-pill, high typographic contrast) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Volume */}
        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-400">Total Settled Volume</span>
            <CreditCard size={15} className="text-[#A31C18]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-neutral-100 tracking-tight tabular-nums">
            {formatCurrency(totalVolume)}
          </div>
          <p className="text-[11px] text-neutral-400 font-mono">
            {completedCount} on-chain settlements
          </p>
        </div>

        {/* KPI 2: Outstanding Invoices */}
        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-400">Outstanding Invoices</span>
            <Clock size={15} className="text-neutral-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-neutral-100 tracking-tight tabular-nums">
            {formatCurrency(outstandingTotal)}
          </div>
          <p className="text-[11px] text-neutral-400 font-mono">
            {pendingCount} awaiting customer payment
          </p>
        </div>

        {/* KPI 3: Invoice Settlement Rate */}
        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-400">Settlement Rate</span>
            <TrendingUp size={15} className="text-[#A31C18]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-neutral-100 tracking-tight tabular-nums">
            {settlementRateDisplay}
          </div>
          <p className="text-[11px] text-neutral-400 font-mono">
            {paidInvoicesCount} of {totalInvoicesCount} invoices paid
          </p>
        </div>

        {/* KPI 4: Total Refunded */}
        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-400">Refunds Issued</span>
            <RotateCcw size={15} className="text-neutral-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-neutral-100 tracking-tight tabular-nums">
            {formatCurrency(totalRefunded)}
          </div>
          <p className="text-[11px] text-neutral-400 font-mono">
            {refunds.length} verified refund transactions
          </p>
        </div>
      </div>

      {/* Middle Section: Payment Activity SVG Chart & Quick Checkout Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Volume Activity Bar/Curve Visualizer strictly in 3-colour palette */}
        <div className="lg:col-span-8 p-6 rounded-xl bg-[#171717] border border-[#171717] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-sm font-bold text-neutral-100">Settlement Velocity Over Time</h2>
              <p className="text-xs text-neutral-400">
                {activeMode === 'sepolia'
                  ? 'Ethereum Sepolia confirmed on-chain transaction amounts'
                  : 'Aggregated daily transaction volume in stablecoins'}
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-[#06110C] text-neutral-300 border border-[#171717]">
              {activeMode === 'sepolia' ? 'Sepolia EVM' : 'USDC / USDT Primary'}
            </span>
          </div>

          {/* SVG Clean Data Graph / Empty State */}
          {activeMode === 'sepolia' && chartData.length === 0 ? (
            <div className="h-52 w-full flex flex-col items-center justify-center rounded bg-[#06110C] border border-[#171717] text-neutral-400 p-6 text-center space-y-2">
              <BarChart3 size={32} className="text-neutral-500 opacity-60" />
              <p className="text-sm font-semibold text-neutral-300">
                No transaction data available yet.
              </p>
              <p className="text-xs text-neutral-500 max-w-sm">
                Perform a verified payment transaction on Ethereum Sepolia to populate the settlement velocity graph.
              </p>
            </div>
          ) : (
            <div className="h-52 w-full flex items-end gap-3 pt-6 pb-2 px-2">
              {chartData.map((d, i) => {
                const heightPct = Math.max(12, Math.round((d.amount / maxChartVal) * 100));
                return (
                  <div key={`${d.label}-${i}`} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="text-[10px] font-mono text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity">
                      ${d.amount > 1000 ? `${(d.amount / 1000).toFixed(1)}k` : d.amount.toFixed(0)}
                    </div>
                    <div
                      className="w-full rounded-t transition-all group-hover:bg-[#A31C18] relative"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: i === chartData.length - 1 ? '#A31C18' : 'rgba(23, 23, 23, 0.95)',
                        borderTop: '2px solid #A31C18',
                        borderLeft: '1px solid rgba(163, 28, 24, 0.3)',
                        borderRight: '1px solid rgba(163, 28, 24, 0.3)',
                      }}
                    />
                    <span className="text-[10px] font-mono text-neutral-400 truncate max-w-full">
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[#06110C] flex items-center justify-between text-xs text-neutral-400">
            <span>
              {activeMode === 'sepolia'
                ? 'Only verified Sepolia blockchain receipts reflected'
                : 'Chart reflects confirmed on-chain and simulated settlements'}
            </span>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-neutral-200 hover:text-neutral-100 flex items-center gap-1 font-semibold"
            >
              <span>Detailed Breakdown</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Right: Unsettled Invoices Spotlight */}
        <div className="lg:col-span-4 p-6 rounded-xl bg-[#171717] border border-[#171717] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#06110C]">
              <h2 className="text-sm font-bold text-neutral-100">Pending Settlements</h2>
              <span className="text-[10px] font-mono text-neutral-400">{pendingCount} Active</span>
            </div>

            <div className="divide-y divide-[#06110C] mt-3">
              {pendingInvoices.length === 0 ? (
                <div className="py-8 text-center text-neutral-400 space-y-1">
                  <p className="text-xs font-semibold text-neutral-300">No pending settlements.</p>
                  <p className="text-[11px] text-neutral-500">
                    {activeMode === 'sepolia'
                      ? 'No outstanding Sepolia invoices awaiting payment.'
                      : 'All invoices have been paid or cancelled.'}
                  </p>
                </div>
              ) : (
                pendingInvoices.slice(0, 3).map((inv) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-neutral-200">{inv.customerName}</p>
                      <span className="text-[10px] font-mono text-neutral-400">
                        {inv.id} · Due {inv.dueDate}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold font-mono text-neutral-100">
                        {inv.amount} {inv.tokenSymbol}
                      </p>
                      <button
                        onClick={() => onOpenCheckout(inv.id)}
                        className="text-[11px] text-[#A31C18] hover:underline flex items-center gap-1 ml-auto font-medium mt-0.5"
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
            className="w-full mt-4 py-2.5 rounded bg-[#06110C] border border-[#171717] text-neutral-200 hover:text-neutral-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>View All Invoices</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Recent On-Chain & Demo Transactions Table */}
      <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-[#06110C]">
          <div>
            <h2 className="text-sm font-bold text-neutral-100">Recent Transactions</h2>
            <p className="text-xs text-neutral-400">
              {activeMode === 'sepolia'
                ? 'Cryptographic receipts validated on Ethereum Sepolia testnet'
                : 'Latest cryptographic receipts and settlement validations'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="text-xs text-neutral-300 hover:text-neutral-100 font-semibold flex items-center gap-1"
          >
            <span>Transaction Ledger</span>
            <ArrowRight size={13} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#06110C] text-neutral-400 font-mono text-[11px]">
                <th className="py-3 px-3">INVOICE / ID</th>
                <th className="py-3 px-3">PAYER / CUSTOMER</th>
                <th className="py-3 px-3">AMOUNT</th>
                <th className="py-3 px-3">TX HASH</th>
                <th className="py-3 px-3">STATUS</th>
                <th className="py-3 px-3">MODE</th>
                <th className="py-3 px-3 text-right">DATE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#06110C] font-mono">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400 font-sans">
                    <p className="text-sm font-semibold text-neutral-300">No transactions found.</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      {activeMode === 'sepolia'
                        ? 'Confirmed Ethereum Sepolia transactions will appear here.'
                        : 'Simulate a payment to populate the ledger.'}
                    </p>
                  </td>
                </tr>
              ) : (
                transactions.slice(0, 5).map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#06110C]/60 transition-colors">
                    <td className="py-3 px-3 font-semibold text-neutral-200">{tx.invoiceId}</td>
                    <td className="py-3 px-3 font-sans text-neutral-300">{tx.customerName}</td>
                    <td className="py-3 px-3 font-bold text-neutral-100 tabular-nums">
                      {formatTokenAmount(tx.amount, tx.tokenSymbol)}
                    </td>
                    <td className="py-3 px-3 text-neutral-400">
                      <span title={tx.transactionHash}>{truncateHash(tx.transactionHash)}</span>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={tx.status} size="sm" />
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded uppercase ${
                          tx.mode === 'blockchain'
                            ? 'bg-[#06110C] text-neutral-200 border border-[#A31C18]/40'
                            : 'bg-[#171717] text-neutral-400 border border-[#171717]'
                        }`}
                      >
                        {tx.mode}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-neutral-400">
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
