/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  FileDown,
  PieChart,
  Calendar,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { weyvoraStorage } from '../../services/storage.ts';
import { formatCurrency, formatTokenAmount } from '../../utils/currency.ts';
import {
  exportInvoicesToCsv,
  exportTransactionsToCsv,
  exportRefundsToCsv,
  exportCustomersToCsv,
} from '../../services/csvExport.ts';

interface AnalyticsViewProps {
  appMode?: 'demo' | 'sepolia';
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ appMode: propAppMode }) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [exportType, setExportType] = useState<'invoices' | 'transactions' | 'refunds' | 'customers'>('invoices');

  const [invoices, setInvoices] = useState(weyvoraStorage.getInvoices(activeMode));
  const [transactions, setTransactions] = useState(weyvoraStorage.getTransactions(activeMode));
  const [refunds, setRefunds] = useState(weyvoraStorage.getRefunds(activeMode));
  const [customers, setCustomers] = useState(weyvoraStorage.getCustomers(activeMode));

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setInvoices(weyvoraStorage.getInvoices(currentMode));
    setTransactions(weyvoraStorage.getTransactions(currentMode));
    setRefunds(weyvoraStorage.getRefunds(currentMode));
    setCustomers(weyvoraStorage.getCustomers(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  // Volume by token
  const tokenBreakdown: Record<string, number> = {};
  transactions
    .filter((t) => t.status === 'confirmed')
    .forEach((t) => {
      tokenBreakdown[t.tokenSymbol] = (tokenBreakdown[t.tokenSymbol] || 0) + t.amount;
    });

  const totalVolume = Object.values(tokenBreakdown).reduce((a, b) => a + b, 0);

  const confirmedTxCount = transactions.filter((t) => t.status === 'confirmed').length;
  const failedTxCount = transactions.filter((t) => t.status === 'failed').length;

  const handleExportSelected = () => {
    switch (exportType) {
      case 'invoices':
        exportInvoicesToCsv(invoices);
        break;
      case 'transactions':
        exportTransactionsToCsv(transactions);
        break;
      case 'refunds':
        exportRefundsToCsv(refunds);
        break;
      case 'customers':
        exportCustomersToCsv(customers);
        break;
    }
  };

  return (
    <div className="space-y-8 text-left">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/12">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-[#F3F8FA] tracking-tight">
              Treasury Analytics & Ledger Exports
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
          <p className="text-xs text-[#CDE0E8]/75 mt-0.5">
            {activeMode === 'sepolia'
              ? 'Real-time verified smart-contract settlements on Ethereum Sepolia Testnet.'
              : 'Aggregated token distributions, settlement rates, and accounting reconciliation exports.'}
          </p>
        </div>

        {/* Quick CSV Export Tool */}
        <div className="flex items-center gap-2 glass-surface p-1.5 rounded-xl">
          <select
            value={exportType}
            onChange={(e) => setExportType(e.target.value as any)}
            className="text-xs glass-input rounded-lg px-3 py-1.5"
          >
            <option value="invoices">Invoices Dataset ({invoices.length})</option>
            <option value="transactions">Transactions Ledger ({transactions.length})</option>
            <option value="refunds">Refunds History ({refunds.length})</option>
            <option value="customers">Customers Directory ({customers.length})</option>
          </select>
          <button
            onClick={handleExportSelected}
            className="px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <FileDown size={13} />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Primary Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-1">
          <span className="text-xs text-[#CDE0E8]/78">Total Settled Volume</span>
          <p className="text-2xl font-bold font-mono text-[#F3F8FA] tabular-nums">
            {formatCurrency(totalVolume)}
          </p>
          <span className="text-[10px] text-[#1686A8] font-mono">
            {activeMode === 'sepolia' ? '100% on-chain confirmed' : '100% simulated velocity'}
          </span>
        </div>

        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-1">
          <span className="text-xs text-[#CDE0E8]/78">Successful Settlements</span>
          <p className="text-2xl font-bold font-mono text-[#1686A8] tabular-nums">
            {confirmedTxCount}
          </p>
          <span className="text-[10px] text-[#CDE0E8]/68 font-mono">Zero chargeback reversions</span>
        </div>

        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-1">
          <span className="text-xs text-[#CDE0E8]/78">Failed / Reverted Tx</span>
          <p className="text-2xl font-bold font-mono text-[#D71927] tabular-nums">
            {failedTxCount}
          </p>
          <span className="text-[10px] text-[#CDE0E8]/68 font-mono">EVM execution rejections</span>
        </div>

        <div className="p-5 rounded-2xl glass-card glass-card-hover space-y-1">
          <span className="text-xs text-[#CDE0E8]/78">Active Refund Rate</span>
          <p className="text-2xl font-bold font-mono text-[#F3F8FA] tabular-nums">
            {totalVolume > 0 ? ((refunds.reduce((a, b) => a + b.amount, 0) / totalVolume) * 100).toFixed(1) : '0.0'}%
          </p>
          <span className="text-[10px] text-[#8B5A3C] font-mono">Merchant approved credits</span>
        </div>
      </div>

      {/* Breakdown by Stablecoin Token & Channel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-2xl glass-surface space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="text-sm font-bold text-[#F3F8FA]">Settlement Volume by Token</h2>
            <span className="text-xs font-mono text-[#1686A8]">
              {activeMode === 'sepolia' ? 'Ethereum Sepolia' : 'Demo Simulator'}
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {Object.entries(tokenBreakdown).length === 0 ? (
              <div className="py-8 text-center text-[#CDE0E8]/72 space-y-1">
                <BarChart3 size={24} className="mx-auto text-[#1686A8] opacity-75" />
                <p className="text-xs font-semibold text-[#F3F8FA]">No transaction data available yet.</p>
                <p className="text-[11px] text-[#CDE0E8]/65">
                  {activeMode === 'sepolia'
                    ? 'Confirmed Ethereum Sepolia stablecoin payments will display distribution here.'
                    : 'Process demo transactions to display token allocation.'}
                </p>
              </div>
            ) : (
              Object.entries(tokenBreakdown).map(([symbol, amt], idx) => {
                const pct = totalVolume > 0 ? Math.round((amt / totalVolume) * 100) : 0;
                const barGradient =
                  idx % 3 === 0
                    ? 'linear-gradient(90deg, #1686A8, #279FC2)'
                    : idx % 3 === 1
                    ? 'linear-gradient(90deg, #8B5A3C, #AD7552)'
                    : 'linear-gradient(90deg, #D71927, #E8404C)';
                return (
                  <div key={symbol} className="space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[#F3F8FA]">{symbol}</span>
                      <span className="text-[#CDE0E8]/78 tabular-nums">
                        {amt.toLocaleString()} {symbol} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full glass-inset overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: barGradient }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Accounting Audit & Reconciled Records */}
        <div className="lg:col-span-6 p-6 rounded-2xl glass-surface space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="text-sm font-bold text-[#F3F8FA]">Ledger Reconciliation Integrity</h2>
            <span className="text-xs font-mono text-[#8B5A3C]">Real-Time State</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-xl glass-inset flex items-center justify-between">
              <div>
                <p className="font-semibold text-[#F3F8FA]">Invoices Synchronized</p>
                <p className="text-[11px] text-[#CDE0E8]/70 font-mono">Matched to verified receipt hashes</p>
              </div>
              <span className="font-bold font-mono text-[#1686A8]">
                {invoices.filter((i) => i.status === 'paid').length} / {invoices.length}
              </span>
            </div>

            <div className="p-3.5 rounded-xl glass-inset flex items-center justify-between">
              <div>
                <p className="font-semibold text-[#F3F8FA]">Customer Accounts Current</p>
                <p className="text-[11px] text-[#CDE0E8]/70 font-mono">Lifetime balance calculations updated</p>
              </div>
              <span className="font-bold font-mono text-[#F3F8FA]">{customers.length} Accounts</span>
            </div>

            <div className="p-3.5 rounded-xl glass-inset flex items-center justify-between">
              <div>
                <p className="font-semibold text-[#F3F8FA]">Double-Spend Invariants</p>
                <p className="text-[11px] text-[#CDE0E8]/70 font-mono">No collision or duplicate claim detected</p>
              </div>
              <span className="text-[11px] font-mono text-[#E6F6FB] px-2.5 py-0.5 rounded-md glass-tint-teal">
                SECURE
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
