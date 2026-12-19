/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Filter,
  Copy,
  ExternalLink,
  Ban,
  Eye,
  FileDown,
  Trash2,
  Check,
  AlertCircle,
  Clock,
  Printer,
} from 'lucide-react';
import { Invoice, InvoiceStatus, SupportedTokenSymbol, Customer } from '../../types/index.ts';
import {
  weyvoraStorage,
  type BackendConnectionStatus,
} from '../../services/storage.ts';
import {
  DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS,
  DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS,
  SUPPORTED_NETWORKS,
  VERIFICATION_LABELS,
  getAllAvailableTokens,
  getNetworkByChainId,
  type RegistryToken,
} from '../../config/tokenRegistry.ts';
import { signInWithGoogle } from '../../lib/firebase.ts';
import { formatTokenAmount, truncateHash } from '../../utils/currency.ts';
import { buildInvoicePaymentUrl } from '../../utils/routing.ts';
import { calculateLineItemsTotal } from '../../services/invoiceRules.ts';
import { exportInvoicesToCsv } from '../../services/csvExport.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { Modal } from '../common/Modal.tsx';

interface InvoicesViewProps {
  appMode?: 'demo' | 'sepolia';
  onOpenCheckout: (invoiceId: string) => void;
  isCreateModalOpen?: boolean;
  onCloseCreateModal?: () => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  appMode: propAppMode,
  onOpenCheckout,
  isCreateModalOpen = false,
  onCloseCreateModal,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [invoices, setInvoices] = useState<Invoice[]>(weyvoraStorage.getInvoices(activeMode));
  const [customers, setCustomers] = useState<Customer[]>(weyvoraStorage.getCustomers(activeMode));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isLocalCreateOpen, setIsLocalCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Invoice Form State
  const initialProfile = weyvoraStorage.getProfile(activeMode);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [description, setDescription] = useState('');
  const [selectedChainId, setSelectedChainId] = useState<number>(
    initialProfile.defaultChainId || 11155111
  );
  const [selectedTokenId, setSelectedTokenId] = useState<string>(
    initialProfile.defaultTokenId || 'sepolia:usdc-circle'
  );
  const [extraAcceptedTokenIds, setExtraAcceptedTokenIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('2026-11-15');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState<{ id: string; description: string; quantity: number; unitPrice: number }[]>([
    { id: '1', description: 'Enterprise Node Provisioning', quantity: 1, unitPrice: 5000 },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingInvoice, setIsSubmittingInvoice] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>(
    weyvoraStorage.getBackendStatus()
  );
  const [backendError, setBackendError] = useState<string | null>(
    weyvoraStorage.getLastBackendError()
  );
  const [authEmail, setAuthEmail] = useState<string | null>(
    weyvoraStorage.getAuthenticatedEmail()
  );

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    const updatedInvoices = weyvoraStorage.getInvoices(currentMode);
    setInvoices(updatedInvoices);
    setCustomers(weyvoraStorage.getCustomers(currentMode));
    setBackendStatus(weyvoraStorage.getBackendStatus());
    setBackendError(weyvoraStorage.getLastBackendError());
    const email = weyvoraStorage.getAuthenticatedEmail();
    setAuthEmail(email);
    if (email) {
      setFormError((prev) =>
        prev && prev.includes('Please sign in with Google') ? null : prev
      );
    }
    setSelectedInvoice((prev) =>
      prev ? updatedInvoices.find((inv) => inv.id === prev.id) || prev : null
    );
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  const handleCopyLink = (invoiceId: string) => {
    const url = buildInvoicePaymentUrl(invoiceId);
    navigator.clipboard.writeText(url);
    setCopiedId(invoiceId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCancelInvoice = async (id: string) => {
    if (confirm(`Are you sure you want to cancel invoice ${id}?`)) {
      await weyvoraStorage.cancelInvoiceAsync(id, activeMode);
      reloadData();
      if (selectedInvoice?.id === id) {
        setSelectedInvoice(null);
      }
    }
  };

  const handleAddLineItem = () => {
    setLineItems([
      ...lineItems,
      { id: Date.now().toString(), description: '', quantity: 1, unitPrice: 0 },
    ]);
  };

  const handleUpdateLineItem = (id: string, field: string, val: string | number) => {
    setLineItems(
      lineItems.map((item) => {
        if (item.id === id) {
          return { ...item, [field]: val };
        }
        return item;
      })
    );
  };

  const handleRemoveLineItem = (id: string) => {
    if (lineItems.length > 1) {
      setLineItems(lineItems.filter((i) => i.id !== id));
    }
  };

  const lineItemsTotal = calculateLineItemsTotal(lineItems);

  const merchantProfile = weyvoraStorage.getProfile(activeMode);
  const acceptedChainIds = merchantProfile.acceptedChainIds?.length
    ? merchantProfile.acceptedChainIds
    : [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS];
  const acceptedTokenIds = merchantProfile.acceptedTokenIds?.length
    ? merchantProfile.acceptedTokenIds
    : [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS];
  const availableRegistryTokens = getAllAvailableTokens(merchantProfile.customTokens || []);
  const availableNetworks = SUPPORTED_NETWORKS.filter((n) => acceptedChainIds.includes(n.chainId));
  const tokensForSelectedNetwork: RegistryToken[] = availableRegistryTokens.filter(
    (t) =>
      t.chainId === selectedChainId &&
      acceptedTokenIds.includes(t.id) &&
      t.paymentSupported
  );
  const fallbackNetworkTokens = availableRegistryTokens.filter(
    (t) => t.chainId === selectedChainId && t.paymentSupported
  );
  const selectableTokens =
    tokensForSelectedNetwork.length > 0 ? tokensForSelectedNetwork : fallbackNetworkTokens;
  const activeSelectedToken =
    selectableTokens.find((t) => t.id === selectedTokenId) || selectableTokens[0];
  const selectedToken: SupportedTokenSymbol = (activeSelectedToken?.symbol || 'USDC') as SupportedTokenSymbol;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerEmail.trim() || !description.trim()) {
      setFormError('Please fill in customer name, email, and invoice description.');
      return;
    }
    if (lineItemsTotal <= 0) {
      setFormError('Total invoice amount must be greater than zero.');
      return;
    }
    if (!activeSelectedToken) {
      setFormError('Please select a verified payment token for this network.');
      return;
    }

    setIsSubmittingInvoice(true);
    setFormError(null);

    try {
      const existingCustomer = customers.find(
        (c) => c.email.toLowerCase() === customerEmail.trim().toLowerCase()
      );
      const snapshotAcceptedIds = Array.from(
        new Set([
          activeSelectedToken.id,
          ...extraAcceptedTokenIds.filter((id) =>
            selectableTokens.some((tok) => tok.id === id)
          ),
        ])
      );

      const { invoice: savedInvoice } = await weyvoraStorage.createInvoiceAsync(
        {
          customerId: existingCustomer?.id || `cust-${Date.now().toString().slice(-5)}`,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          description: description.trim(),
          amount: lineItemsTotal,
          tokenSymbol: activeSelectedToken.symbol as SupportedTokenSymbol,
          tokenAddress: activeSelectedToken.contractAddress,
          tokenId: activeSelectedToken.id,
          tokenDecimals: activeSelectedToken.decimals,
          tokenVerificationStatus: activeSelectedToken.verificationStatus,
          acceptedTokenIds: snapshotAcceptedIds,
          chainId: activeSelectedToken.chainId,
          network: activeSelectedToken.networkName,
          lineItems: lineItems.map((item) => ({
            ...item,
            total: item.quantity * item.unitPrice,
          })),
          notes: notes.trim(),
          dueDate,
          paymentMode: activeMode === 'sepolia' ? 'blockchain' : 'demo',
        },
        activeMode
      );

      reloadData();
      setIsLocalCreateOpen(false);
      if (onCloseCreateModal) onCloseCreateModal();

      // Reset Form
      setCustomerName('');
      setCustomerEmail('');
      setDescription('');
      setNotes('');
      setExtraAcceptedTokenIds([]);
      setFormError(null);
      setSelectedInvoice(savedInvoice);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to save invoice in shared storage. Please try again.';
      setFormError(msg);
    } finally {
      setIsSubmittingInvoice(false);
    }
  };

  // Filtered List
  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const isModalOpen = isCreateModalOpen || isLocalCreateOpen;
  const handleCloseModal = () => {
    setIsLocalCreateOpen(false);
    if (onCloseCreateModal) onCloseCreateModal();
  };

  return (
    <div className="space-y-6 text-left">
      {/* Top Controls: Title, Search, Filters, CSV Export, Create Invoice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-xl font-bold text-[#F3F8FA] tracking-tight">
            Invoice Management
          </h1>
          <p className="text-xs text-[#CDE0E8]/65 mt-0.5">
            Create, distribute, and reconcile crypto receivables across supported tokens.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => exportInvoicesToCsv(filteredInvoices)}
            className="px-3.5 py-2 text-xs font-semibold glass-btn-ghost rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <FileDown size={14} className="text-[#1686A8]" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsLocalCreateOpen(true)}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider glass-btn-primary rounded-lg flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* Shared Backend Connectivity Diagnostic Banner */}
      {backendStatus === 'unreachable' && backendError && (
        <div className="p-4 rounded-2xl glass-tint-crimson flex items-start gap-3 text-xs">
          <AlertCircle size={16} className="text-[#D71927] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-[#F3F8FA]">Shared Merchant Ledger API Unreachable</p>
            <p className="text-[#E8F1F5]/90 font-mono leading-relaxed">{backendError}</p>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 glass-surface p-3 rounded-2xl">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#CDE0E8]/55" />
          <input
            type="text"
            placeholder="Search by invoice ID, customer name, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs glass-input rounded-lg"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Filter size={14} className="text-[#1686A8]" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs glass-input rounded-lg px-3 py-1.5"
          >
            <option value="all">All Statuses ({invoices.length})</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="payment_pending">Payment Pending</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Invoice Data Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-white/10 text-[#CDE0E8]/60 font-mono text-[11px] bg-white/[0.03]">
                <th className="py-3.5 px-4">INVOICE ID</th>
                <th className="py-3.5 px-4">CUSTOMER</th>
                <th className="py-3.5 px-4">DESCRIPTION</th>
                <th className="py-3.5 px-4">AMOUNT</th>
                <th className="py-3.5 px-4">STATUS</th>
                <th className="py-3.5 px-4">DUE DATE</th>
                <th className="py-3.5 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#CDE0E8]/60">
                    <p className="text-sm font-semibold text-[#E8F1F5]">
                      {invoices.length === 0 ? 'No invoices found.' : 'No invoices matching search filters.'}
                    </p>
                    <p className="text-xs text-[#CDE0E8]/55 mt-1">
                      {invoices.length === 0
                        ? (activeMode === 'sepolia'
                            ? 'No invoices created in Ethereum Sepolia environment yet.'
                            : 'No demonstration invoices available.')
                        : 'Try adjusting your search criteria or clear status filters.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#1686A8]/[0.08] transition-colors group">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#F3F8FA]">
                      {inv.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#F3F8FA]">{inv.customerName}</p>
                      <p className="text-[11px] text-[#CDE0E8]/60 font-mono">{inv.customerEmail}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#E8F1F5]/85 max-w-xs truncate">
                      {inv.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-[#F3F8FA] tabular-nums">
                      {formatTokenAmount(inv.amount, inv.tokenSymbol)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={inv.status} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#CDE0E8]/65">
                      {inv.dueDate}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedInvoice(inv)}
                          className="p-1.5 rounded-lg text-[#CDE0E8]/65 hover:text-[#F3F8FA] hover:bg-white/10 transition-colors cursor-pointer"
                          title="View Invoice Details"
                          aria-label={`View details for ${inv.id}`}
                        >
                          <Eye size={14} />
                        </button>

                        <button
                          onClick={() => handleCopyLink(inv.id)}
                          className="px-2 py-1 rounded-lg text-[11px] font-mono glass-btn-ghost flex items-center gap-1 cursor-pointer"
                          title="Copy Payment Link"
                          aria-label={`Copy Payment Link for ${inv.id}`}
                        >
                          {copiedId === inv.id ? (
                            <>
                              <Check size={12} className="text-[#1686A8]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} className="text-[#1686A8]" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => onOpenCheckout(inv.id)}
                          className="p-1.5 rounded-lg text-[#CDE0E8]/65 hover:text-[#1686A8] hover:bg-[#1686A8]/15 transition-colors cursor-pointer"
                          title="Open Payment Page"
                          aria-label={`Open checkout for ${inv.id}`}
                        >
                          <ExternalLink size={14} />
                        </button>

                        {inv.status === 'unpaid' && (
                          <button
                            onClick={() => handleCancelInvoice(inv.id)}
                            className="p-1.5 rounded-lg text-[#CDE0E8]/55 hover:text-[#D71927] hover:bg-[#D71927]/15 transition-colors cursor-pointer"
                            title="Cancel Invoice"
                            aria-label={`Cancel ${inv.id}`}
                          >
                            <Ban size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail View Drawer / Modal */}
      {selectedInvoice && (
        <Modal
          isOpen={Boolean(selectedInvoice)}
          onClose={() => setSelectedInvoice(null)}
          title={`Invoice ${selectedInvoice.id}`}
          subtitle={`Created on ${new Date(selectedInvoice.createdAt).toLocaleDateString()}`}
          maxWidth="2xl"
        >
          <div className="space-y-6">
            {/* Header Status & Amount */}
            <div className="flex items-center justify-between p-4 rounded-xl glass-inset">
              <div>
                <span className="text-[10px] uppercase font-mono text-[#CDE0E8]/60 block">Total Due</span>
                <span className="text-2xl font-bold font-mono text-[#F3F8FA]">
                  {formatTokenAmount(selectedInvoice.amount, selectedInvoice.tokenSymbol)}
                </span>
              </div>
              <StatusBadge status={selectedInvoice.status} />
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-3 rounded-xl glass-inset">
                <span className="text-[#CDE0E8]/60 block mb-1">BILLED TO</span>
                <p className="font-bold text-[#F3F8FA] font-sans">{selectedInvoice.customerName}</p>
                <p className="text-[#CDE0E8]/65">{selectedInvoice.customerEmail}</p>
              </div>
              <div className="p-3 rounded-xl glass-inset">
                <span className="text-[#CDE0E8]/60 block mb-1">TERMS & TIMING</span>
                <p className="text-[#E8F1F5]">Due Date: {selectedInvoice.dueDate}</p>
                <p className="text-[#CDE0E8]/65">Mode: {selectedInvoice.paymentMode}</p>
              </div>
            </div>

            {/* Immutable Token & Network Snapshot */}
            <div className="p-3.5 rounded-xl glass-tint-teal text-[11px] font-mono space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#1686A8] uppercase font-semibold">LOCKED SETTLEMENT SNAPSHOT</span>
                {selectedInvoice.tokenVerificationStatus && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[#F3F8FA]">
                    {VERIFICATION_LABELS[selectedInvoice.tokenVerificationStatus]}
                  </span>
                )}
              </div>
              <p className="text-[#F3F8FA]">
                Network: {selectedInvoice.network || getNetworkByChainId(selectedInvoice.chainId)?.name || 'Ethereum Sepolia'} (Chain {selectedInvoice.chainId || 11155111})
              </p>
              <p className="text-[#E8F1F5]/85 break-all">
                Token: {selectedInvoice.tokenSymbol} · {selectedInvoice.tokenAddress} ({selectedInvoice.tokenDecimals ?? 6} decimals)
              </p>
              {selectedInvoice.recipientAddress && (
                <p className="text-[#CDE0E8]/70 break-all">
                  Vault: {selectedInvoice.recipientAddress}
                </p>
              )}
            </div>

            {/* Line Items Table */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#E8F1F5] block mb-2">
                Line Items
              </span>
              <div className="border border-white/12 rounded-xl overflow-hidden glass-inset">
                <table className="w-full text-xs text-left">
                  <thead className="bg-white/[0.04] text-[#CDE0E8]/60 font-mono text-[11px]">
                    <tr>
                      <th className="p-2.5">Item Description</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5 text-right">Unit Price</th>
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {selectedInvoice.lineItems.map((item) => (
                      <tr key={item.id}>
                        <td className="p-2.5 text-[#E8F1F5]">{item.description}</td>
                        <td className="p-2.5 text-center font-mono text-[#E8F1F5]/85">{item.quantity}</td>
                        <td className="p-2.5 text-right font-mono text-[#E8F1F5]/85">${item.unitPrice}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-[#F3F8FA]">${item.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment Hash if Paid */}
            {selectedInvoice.paymentHash && (
              <div className="p-3 rounded-xl glass-inset text-xs font-mono space-y-1">
                <span className="text-[#CDE0E8]/60 block">SETTLEMENT TRANSACTION HASH</span>
                <p className="text-[#E8F1F5] break-all">{selectedInvoice.paymentHash}</p>
                <p className="text-[#CDE0E8]/60 text-[10px]">
                  Confirmed at: {selectedInvoice.paidAt ? new Date(selectedInvoice.paidAt).toLocaleString() : 'Recent'}
                </p>
              </div>
            )}

            {/* Shareable Payment Link */}
            <div className="p-3 rounded-xl glass-inset space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#CDE0E8]/60">
                  SHAREABLE PAYMENT URL
                </span>
                <span className="text-[10px] font-mono text-[#1686A8]">
                  {selectedInvoice.tokenSymbol} · {selectedInvoice.paymentMode === 'blockchain' ? 'Sepolia' : 'Demo'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={buildInvoicePaymentUrl(selectedInvoice.id)}
                  className="flex-1 glass-input rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleCopyLink(selectedInvoice.id)}
                  className="px-3 py-1.5 rounded-lg glass-btn-ghost text-xs font-mono flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedId === selectedInvoice.id ? <Check size={13} className="text-[#1686A8]" /> : <Copy size={13} className="text-[#1686A8]" />}
                  <span>{copiedId === selectedInvoice.id ? 'Copied' : 'Copy Payment Link'}</span>
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-lg glass-btn-ghost text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={13} className="text-[#8B5A3C]" />
                <span>Print Invoice</span>
              </button>

              <button
                onClick={() => {
                  const id = selectedInvoice.id;
                  setSelectedInvoice(null);
                  onOpenCheckout(id);
                }}
                className="px-4 py-2 rounded-lg glass-btn-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <span>Open Payment Page</span>
                <ExternalLink size={13} />
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Invoice Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title="Create New Stablecoin Invoice"
          subtitle="Generate a verified billing request with smart-contract settlement rules"
          maxWidth="2xl"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl glass-tint-crimson flex items-center justify-between gap-3 text-xs text-[#F3F8FA]">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-[#D71927]" />
                  <span>{formError}</span>
                </div>
                {!authEmail && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const user = await signInWithGoogle();
                        if (user) {
                          await weyvoraStorage.ensureBackendMerchantSession(activeMode);
                          setFormError(null);
                        }
                      } catch (err: unknown) {
                        setFormError(
                          err instanceof Error ? err.message : 'Google sign-in failed.'
                        );
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg glass-btn-primary font-bold uppercase tracking-wider text-[10px] shrink-0 cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            )}

            {/* Customer Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Customer / Organization</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Corporation"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full glass-input rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Customer Email</label>
                <input
                  type="email"
                  required
                  placeholder="finance@acme.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full glass-input rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Invoice Description */}
            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Invoice Description</label>
              <input
                type="text"
                required
                placeholder="e.g. Q3 High-Throughput Dedicated Node Deployment"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            {/* Network, Verified Token Contract & Due Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Network</label>
                <select
                  value={selectedChainId}
                  onChange={(e) => {
                    const nextChain = Number(e.target.value);
                    setSelectedChainId(nextChain);
                    setExtraAcceptedTokenIds([]);
                    const firstForChain = availableRegistryTokens.find(
                      (t) => t.chainId === nextChain && acceptedTokenIds.includes(t.id)
                    ) || availableRegistryTokens.find((t) => t.chainId === nextChain);
                    if (firstForChain) setSelectedTokenId(firstForChain.id);
                  }}
                  className="w-full glass-input rounded-lg px-3 py-2 text-xs"
                >
                  {(availableNetworks.length > 0 ? availableNetworks : SUPPORTED_NETWORKS).map((net) => (
                    <option key={net.chainId} value={net.chainId}>
                      {net.shortName} ({net.chainId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                  Primary Settlement Token
                </label>
                <select
                  value={activeSelectedToken?.id || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedTokenId(nextId);
                    setExtraAcceptedTokenIds((prev) => prev.filter((id) => id !== nextId));
                  }}
                  className="w-full glass-input rounded-lg px-3 py-2 text-xs"
                >
                  {selectableTokens.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.displayName} · {t.tokenType === 'native' ? 'Native' : truncateHash(t.contractAddress)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full glass-input rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>

            {activeSelectedToken && (
              <div className="p-3 rounded-xl glass-inset text-[11px] font-mono text-[#CDE0E8]/70 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    Contract: <span className="text-[#F3F8FA]">{activeSelectedToken.contractAddress}</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1686A8]/20 border border-[#1686A8]/40 text-[#F3F8FA] shrink-0">
                    {VERIFICATION_LABELS[activeSelectedToken.verificationStatus]} · {activeSelectedToken.decimals} dec
                  </span>
                </div>
                {selectableTokens.length > 1 && (
                  <div className="pt-1.5 border-t border-white/10 space-y-1">
                    <span className="text-[10px] text-[#CDE0E8]/65 block">
                      Optional: also allow customers to pay this invoice using:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {selectableTokens
                        .filter((t) => t.id !== activeSelectedToken.id)
                        .map((alt) => {
                          const enabled = extraAcceptedTokenIds.includes(alt.id);
                          return (
                            <label
                              key={alt.id}
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.06] border border-white/12 text-[10px] text-[#E8F1F5] cursor-pointer hover:border-[#1686A8]/50 transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={() =>
                                  setExtraAcceptedTokenIds((prev) =>
                                    prev.includes(alt.id)
                                      ? prev.filter((id) => id !== alt.id)
                                      : [...prev, alt.id]
                                  )
                                }
                                className="accent-[#1686A8]"
                              />
                              <span>
                                {alt.symbol} ({truncateHash(alt.contractAddress)})
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Line Items Editor */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#E8F1F5]">
                  Line Items
                </span>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="text-xs text-[#1686A8] hover:text-[#F3F8FA] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Line Item</span>
                </button>
              </div>

              <div className="space-y-2">
                {lineItems.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-2 glass-inset p-2 rounded-xl">
                    <input
                      type="text"
                      placeholder="Item description"
                      value={item.description}
                      onChange={(e) => handleUpdateLineItem(item.id, 'description', e.target.value)}
                      className="flex-1 bg-transparent text-xs text-[#F3F8FA] placeholder-[#CDE0E8]/45 px-2 py-1 focus:outline-none"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => handleUpdateLineItem(item.id, 'quantity', parseInt(e.target.value) || 1)}
                      className="w-16 glass-input rounded-lg text-center text-xs font-mono px-1 py-1"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[#CDE0E8]/60">$</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Price"
                        value={item.unitPrice}
                        onChange={(e) => handleUpdateLineItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="w-24 glass-input rounded-lg text-right text-xs font-mono px-2 py-1"
                      />
                    </div>
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLineItem(item.id)}
                        className="p-1 text-[#CDE0E8]/55 hover:text-[#D71927] transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Live Line Item Calculation Total */}
              <div className="p-3 glass-tint-teal rounded-xl flex items-center justify-between text-xs font-mono">
                <span className="text-[#E8F1F5]/80">Total Calculated Invoice Amount:</span>
                <span className="text-base font-bold text-[#F3F8FA]">
                  {lineItemsTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} {selectedToken}
                </span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">Settlement Notes (Optional)</label>
              <textarea
                rows={2}
                placeholder="e.g. Transfer directly via Sepolia testnet; receipt auto-triggers webhook."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-lg glass-btn-ghost text-xs font-mono cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingInvoice}
                className="px-5 py-2 rounded-lg glass-btn-primary disabled:opacity-50 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {isSubmittingInvoice ? 'Saving to Shared Ledger...' : 'Create & Generate Link'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
