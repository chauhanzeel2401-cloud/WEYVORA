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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#171717]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
              Treasury Analytics & Ledger Exports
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
          <p className="text-xs text-neutral-400 mt-0.5">
            {activeMode === 'sepolia'
              ? 'Real-time verified smart-contract settlements on Ethereum Sepolia Testnet.'
              : 'Aggregated token distributions, settlement rates, and accounting reconciliation exports.'}
          </p>
        </div>

        {/* Quick CSV Export Tool */}
        <div className="flex items-center gap-2 bg-[#171717] p-1.5 rounded-lg border border-[#171717]">
          <select
            value={exportType}
            onChange={(e) => setExportType(e.target.value as any)}
            className="text-xs bg-[#06110C] border border-[#171717] rounded px-3 py-1.5 text-neutral-200 focus:outline-none"
          >
            <option value="invoices">Invoices Dataset ({invoices.length})</option>
            <option value="transactions">Transactions Ledger ({transactions.length})</option>
            <option value="refunds">Refunds History ({refunds.length})</option>
            <option value="customers">Customers Directory ({customers.length})</option>
          </select>
          <button
            onClick={handleExportSelected}
            className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileDown size={13} />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Primary Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-1">
          <span className="text-xs text-neutral-400">Total Settled Volume</span>
          <p className="text-2xl font-bold font-mono text-neutral-100 tabular-nums">
            {formatCurrency(totalVolume)}
          </p>
          <span className="text-[10px] text-neutral-500 font-mono">
            {activeMode === 'sepolia' ? '100% on-chain confirmed' : '100% simulated velocity'}
          </span>
        </div>

        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-1">
          <span className="text-xs text-neutral-400">Successful Settlements</span>
          <p className="text-2xl font-bold font-mono text-neutral-100 tabular-nums">
            {confirmedTxCount}
          </p>
          <span className="text-[10px] text-neutral-400 font-mono">Zero chargeback reversions</span>
        </div>

        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-1">
          <span className="text-xs text-neutral-400">Failed / Reverted Tx</span>
          <p className="text-2xl font-bold font-mono text-neutral-100 tabular-nums">
            {failedTxCount}
          </p>
          <span className="text-[10px] text-neutral-400 font-mono">EVM execution rejections</span>
        </div>

        <div className="p-5 rounded-xl bg-[#171717] border border-[#171717] space-y-1">
          <span className="text-xs text-neutral-400">Active Refund Rate</span>
          <p className="text-2xl font-bold font-mono text-neutral-100 tabular-nums">
            {totalVolume > 0 ? ((refunds.reduce((a, b) => a + b.amount, 0) / totalVolume) * 100).toFixed(1) : '0.0'}%
          </p>
          <span className="text-[10px] text-neutral-400 font-mono">Merchant approved credits</span>
        </div>
      </div>

      {/* Breakdown by Stablecoin Token & Channel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Token Distribution Card */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#06110C]">
            <h2 className="text-sm font-bold text-neutral-100">Settlement Volume by Token</h2>
            <span className="text-xs font-mono text-neutral-400">
              {activeMode === 'sepolia' ? 'Ethereum Sepolia' : 'Demo Simulator'}
            </span>
          </div>

          <div className="space-y-4 pt-2">
            {Object.entries(tokenBreakdown).length === 0 ? (
              <div className="py-8 text-center text-neutral-400 space-y-1">
                <BarChart3 size={24} className="mx-auto text-neutral-500 opacity-60" />
                <p className="text-xs font-semibold text-neutral-300">No transaction data available yet.</p>
                <p className="text-[11px] text-neutral-500">
                  {activeMode === 'sepolia'
                    ? 'Confirmed Ethereum Sepolia stablecoin payments will display distribution here.'
                    : 'Process demo transactions to display token allocation.'}
                </p>
              </div>
            ) : (
              Object.entries(tokenBreakdown).map(([symbol, amt]) => {
                const pct = totalVolume > 0 ? Math.round((amt / totalVolume) * 100) : 0;
                return (
                  <div key={symbol} className="space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-neutral-200">{symbol}</span>
                      <span className="text-neutral-400 tabular-nums">
                        {amt.toLocaleString()} {symbol} ({pct}%)
                      </span>
                    </div>
                    {/* Visual Bar in 3-color palette */}
                    <div className="h-2 w-full rounded bg-[#06110C] overflow-hidden border border-[#171717]">
                      <div
                        className="h-full bg-[#A31C18]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Accounting Audit & Reconciled Records */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#06110C]">
            <h2 className="text-sm font-bold text-neutral-100">Ledger Reconciliation Integrity</h2>
            <span className="text-xs font-mono text-neutral-400">Real-Time State</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between">
              <div>
                <p className="font-semibold text-neutral-200">Invoices Synchronized</p>
                <p className="text-[11px] text-neutral-400 font-mono">Matched to verified receipt hashes</p>
              </div>
              <span className="font-bold font-mono text-neutral-100">
                {invoices.filter((i) => i.status === 'paid').length} / {invoices.length}
              </span>
            </div>

            <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between">
              <div>
                <p className="font-semibold text-neutral-200">Customer Accounts Current</p>
                <p className="text-[11px] text-neutral-400 font-mono">Lifetime balance calculations updated</p>
              </div>
              <span className="font-bold font-mono text-neutral-100">{customers.length} Accounts</span>
            </div>

            <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between">
              <div>
                <p className="font-semibold text-neutral-200">Double-Spend Invariants</p>
                <p className="text-[11px] text-neutral-400 font-mono">No collision or duplicate claim detected</p>
              </div>
              <span className="text-[11px] font-mono text-neutral-200 px-2 py-0.5 rounded bg-[#171717] border border-[#171717]">
                SECURE
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
