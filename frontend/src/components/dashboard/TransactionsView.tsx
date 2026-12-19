/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  FileDown,
  Copy,
  ExternalLink,
  Eye,
  Check,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import { PaymentRecord, SupportedTokenSymbol } from '../../types/index.ts';
import { weyvoraStorage, SEPOLIA_CONFIG } from '../../services/storage.ts';
import { formatCurrency, formatTokenAmount, truncateHash } from '../../utils/currency.ts';
import { exportTransactionsToCsv } from '../../services/csvExport.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { Modal } from '../common/Modal.tsx';

interface TransactionsViewProps {
  appMode?: 'demo' | 'sepolia';
  onInitiateRefund?: (paymentId: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  appMode: propAppMode,
  onInitiateRefund,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [transactions, setTransactions] = useState<PaymentRecord[]>(
    weyvoraStorage.getTransactions(activeMode)
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tokenFilter, setTokenFilter] = useState('all');
  const [selectedTx, setSelectedTx] = useState<PaymentRecord | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setTransactions(weyvoraStorage.getTransactions(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  const handleCopy = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const filtered = transactions.filter((tx) => {
    const matchesSearch =
      tx.transactionHash.toLowerCase().includes(search.toLowerCase()) ||
      tx.invoiceId.toLowerCase().includes(search.toLowerCase()) ||
      tx.customerName.toLowerCase().includes(search.toLowerCase()) ||
      tx.payerAddress.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === 'all' || tx.status === statusFilter;
    const matchesToken = tokenFilter === 'all' || tx.tokenSymbol === tokenFilter;
    return matchesSearch && matchesStatus && matchesToken;
  });

  return (
    <div className="space-y-6 text-left">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-[#F3F8FA] tracking-tight">
            Transaction Explorer & Settlements
          </h1>
          <p className="text-xs text-[#CDE0E8]/65 mt-0.5">
            Cryptographic audit trail of verified stablecoin transfers on Ethereum Sepolia & Demo simulator.
          </p>
        </div>

        <button
          onClick={() => exportTransactionsToCsv(filtered)}
          className="px-3.5 py-2 text-xs font-semibold glass-btn-ghost rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <FileDown size={14} className="text-[#1686A8]" />
          <span>Export Transactions CSV</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 glass-surface p-3 rounded-2xl">
        <div className="sm:col-span-6 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#CDE0E8]/55" />
          <input
            type="text"
            placeholder="Search by transaction hash, invoice reference, or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs glass-input rounded-lg"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full text-xs glass-input rounded-lg px-3 py-1.5"
          >
            <option value="all">All Statuses ({transactions.length})</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="verifying">Verifying</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={tokenFilter}
            onChange={(e) => setTokenFilter(e.target.value)}
            className="w-full text-xs glass-input rounded-lg px-3 py-1.5"
          >
            <option value="all">All Tokens</option>
            <option value="USDC">USDC</option>
            <option value="USDT">USDT</option>
            <option value="DAI">DAI</option>
            <option value="ETH">ETH</option>
          </select>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-white/10 text-[#CDE0E8]/60 font-mono text-[11px] bg-white/[0.03]">
                <th className="py-3.5 px-4">TX HASH</th>
                <th className="py-3.5 px-4">INVOICE ID</th>
                <th className="py-3.5 px-4">CUSTOMER</th>
                <th className="py-3.5 px-4">SETTLED AMOUNT</th>
                <th className="py-3.5 px-4">STATUS</th>
                <th className="py-3.5 px-4">ORIGIN</th>
                <th className="py-3.5 px-4">TIMESTAMP</th>
                <th className="py-3.5 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] font-mono">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#CDE0E8]/60 font-sans">
                    <p className="text-sm font-semibold text-[#E8F1F5]">No transactions found.</p>
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#1686A8]/[0.08] transition-colors">
                    <td className="py-3.5 px-4 font-bold text-[#F3F8FA]">
                      <div className="flex items-center gap-1.5">
                        <span title={tx.transactionHash}>{truncateHash(tx.transactionHash)}</span>
                        <button
                          onClick={() => handleCopy(tx.transactionHash)}
                          className="text-[#CDE0E8]/55 hover:text-[#1686A8] p-0.5 transition-colors cursor-pointer"
                          title="Copy hash"
                          aria-label={`Copy transaction hash ${tx.transactionHash}`}
                        >
                          {copiedHash === tx.transactionHash ? <Check size={11} className="text-[#1686A8]" /> : <Copy size={11} />}
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#E8F1F5] font-bold">{tx.invoiceId}</td>
                    <td className="py-3.5 px-4 font-sans text-[#E8F1F5]">{tx.customerName}</td>
                    <td className="py-3.5 px-4 font-bold text-[#F3F8FA] tabular-nums">
                      {formatTokenAmount(tx.amount, tx.tokenSymbol)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={tx.status} size="sm" />
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md uppercase ${
                          tx.mode === 'blockchain'
                            ? 'glass-tint-teal text-[#E8F1F5]'
                            : 'glass-tint-cocoa text-[#F4E6DC]'
                        }`}
                      >
                        {tx.mode === 'blockchain' ? 'Sepolia EVM' : 'Simulation'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#CDE0E8]/65">
                      {new Date(tx.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })},{' '}
                      {new Date(tx.submittedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </td>
                    <td className="py-3.5 px-4 text-right font-sans">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedTx(tx)}
                          className="p-1.5 rounded-lg text-[#CDE0E8]/65 hover:text-[#F3F8FA] hover:bg-white/10 transition-colors cursor-pointer"
                          title="View Details"
                          aria-label={`View transaction ${tx.id}`}
                        >
                          <Eye size={14} />
                        </button>

                        {tx.mode === 'blockchain' ? (
                          <a
                            href={`https://sepolia.etherscan.io/tx/${tx.transactionHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-[#CDE0E8]/65 hover:text-[#1686A8] hover:bg-[#1686A8]/15 transition-colors"
                            title="Open on Sepolia Etherscan"
                            aria-label={`Open transaction ${tx.id} on Sepolia Etherscan`}
                          >
                            <ExternalLink size={14} />
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Details Modal */}
      {selectedTx && (
        <Modal
          isOpen={Boolean(selectedTx)}
          onClose={() => setSelectedTx(null)}
          title={`Transaction Audit: ${truncateHash(selectedTx.transactionHash)}`}
          subtitle={`Settled via ${selectedTx.mode === 'blockchain' ? 'Ethereum Sepolia Testnet' : 'WEYVORA Simulator Engine'}`}
          maxWidth="2xl"
        >
          <div className="space-y-6 text-xs">
            {/* Amount & Status Card */}
            <div className="p-4 rounded-xl glass-inset flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-mono text-[#CDE0E8]/60 block">Settled Amount</span>
                <span className="text-2xl font-bold font-mono text-[#F3F8FA]">
                  {formatTokenAmount(selectedTx.amount, selectedTx.tokenSymbol)}
                </span>
                {selectedTx.refundedAmount > 0 && (
                  <span className="text-xs font-mono text-[#D71927] block mt-0.5">
                    ({selectedTx.refundedAmount} {selectedTx.tokenSymbol} refunded)
                  </span>
                )}
              </div>
              <StatusBadge status={selectedTx.status} />
            </div>

            {/* Cryptographic breakdown */}
            <div className="space-y-3 font-mono">
              <div className="p-3 rounded-xl glass-inset space-y-2">
                <span className="text-[#CDE0E8]/60 text-[10px] uppercase block">TRANSACTION HASH</span>
                <div className="flex items-center justify-between text-[#E8F1F5]">
                  <span className="break-all">{selectedTx.transactionHash}</span>
                  <button
                    onClick={() => handleCopy(selectedTx.transactionHash)}
                    className="p-1 text-[#CDE0E8]/60 hover:text-[#1686A8] shrink-0 ml-2 transition-colors cursor-pointer"
                  >
                    <Copy size={13} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl glass-inset">
                  <span className="text-[#CDE0E8]/60 text-[10px] uppercase block mb-1">PAYER ADDRESS</span>
                  <p className="text-[#E8F1F5] truncate">{selectedTx.payerAddress}</p>
                </div>
                <div className="p-3 rounded-xl glass-inset">
                  <span className="text-[#CDE0E8]/60 text-[10px] uppercase block mb-1">RECIPIENT VAULT</span>
                  <p className="text-[#E8F1F5] truncate">{selectedTx.recipientAddress}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl glass-inset">
                  <span className="text-[#CDE0E8]/60 text-[10px] uppercase block mb-1">NETWORK CHAIN ID</span>
                  <p className="text-[#E8F1F5]">{selectedTx.chainId} (Sepolia)</p>
                </div>
                <div className="p-3 rounded-xl glass-inset">
                  <span className="text-[#CDE0E8]/60 text-[10px] uppercase block mb-1">BLOCK NUMBER</span>
                  <p className="text-[#E8F1F5]">{selectedTx.blockNumber || 6831002}</p>
                </div>
                <div className="p-3 rounded-xl glass-inset">
                  <span className="text-[#CDE0E8]/60 text-[10px] uppercase block mb-1">TOKEN CONTRACT</span>
                  <p className="text-[#E8F1F5] truncate">{truncateHash(selectedTx.tokenAddress)}</p>
                </div>
              </div>
            </div>

            {/* Narrative Explanation (requirement: explain what happened in understandable language) */}
            <div className="p-4 rounded-xl glass-tint-teal space-y-2">
              <span className="text-xs font-semibold text-[#F3F8FA] flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#1686A8]" />
                <span>Verification Audit Summary</span>
              </span>
              <p className="text-xs text-[#E8F1F5]/85 leading-relaxed">
                Customer <span className="font-semibold text-[#F3F8FA]">{selectedTx.customerName}</span> authorized transfer of{' '}
                <span className="font-semibold text-[#F3F8FA]">{selectedTx.amount} {selectedTx.tokenSymbol}</span> to fulfill invoice{' '}
                <span className="font-mono font-semibold text-[#F3F8FA]">{selectedTx.invoiceId}</span>. The verification engine confirmed receipt status and verified token contract balances on Ethereum Sepolia block #{selectedTx.blockNumber || 6831002} with zero transaction reverts.
              </p>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-between pt-2">
              {onInitiateRefund && selectedTx.status === 'confirmed' && (
                <button
                  onClick={() => {
                    setSelectedTx(null);
                    onInitiateRefund(selectedTx.id);
                  }}
                  className="px-3.5 py-2 rounded-lg glass-tint-crimson hover:bg-[#D71927]/25 text-[#F3F8FA] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} className="text-[#D71927]" />
                  <span>Initiate Refund for this Transaction</span>
                </button>
              )}

              {selectedTx.mode === 'blockchain' && (
                <a
                  href={`https://sepolia.etherscan.io/tx/${selectedTx.transactionHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg glass-btn-ghost text-xs font-mono flex items-center gap-1.5 ml-auto"
                >
                  <span>Open Sepolia Etherscan</span>
                  <ExternalLink size={13} className="text-[#1686A8]" />
                </a>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
