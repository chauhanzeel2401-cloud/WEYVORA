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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#171717]">
        <div>
          <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
            Invoice Management
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Create, distribute, and reconcile crypto receivables across supported tokens.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => exportInvoicesToCsv(filteredInvoices)}
            className="px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:text-neutral-100 bg-[#171717] border border-[#171717] rounded flex items-center gap-1.5 transition-colors"
          >
            <FileDown size={14} />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsLocalCreateOpen(true)}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* Shared Backend Connectivity Diagnostic Banner */}
      {backendStatus === 'unreachable' && backendError && (
        <div className="p-4 rounded-xl bg-[#171717] border border-[#A31C18]/60 flex items-start gap-3 text-xs">
          <AlertCircle size={16} className="text-[#A31C18] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-neutral-100">Shared Merchant Ledger API Unreachable</p>
            <p className="text-neutral-300 font-mono leading-relaxed">{backendError}</p>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#171717] p-3 rounded-lg border border-[#171717]">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            placeholder="Search by invoice ID, customer name, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-[#06110C] border border-[#171717] rounded text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-[#A31C18]"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Filter size={14} className="text-neutral-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-[#06110C] border border-[#171717] rounded px-3 py-1.5 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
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
      <div className="bg-[#171717] border border-[#171717] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#06110C] text-neutral-400 font-mono text-[11px] bg-[#171717]">
                <th className="py-3.5 px-4">INVOICE ID</th>
                <th className="py-3.5 px-4">CUSTOMER</th>
                <th className="py-3.5 px-4">DESCRIPTION</th>
                <th className="py-3.5 px-4">AMOUNT</th>
                <th className="py-3.5 px-4">STATUS</th>
                <th className="py-3.5 px-4">DUE DATE</th>
                <th className="py-3.5 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#06110C]">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    <p className="text-sm font-semibold text-neutral-300">
                      {invoices.length === 0 ? 'No invoices found.' : 'No invoices matching search filters.'}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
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
                  <tr key={inv.id} className="hover:bg-[#06110C]/60 transition-colors group">
                    <td className="py-3.5 px-4 font-mono font-bold text-neutral-200">
                      {inv.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-neutral-100">{inv.customerName}</p>
                      <p className="text-[11px] text-neutral-400 font-mono">{inv.customerEmail}</p>
                    </td>
                    <td className="py-3.5 px-4 text-neutral-300 max-w-xs truncate">
                      {inv.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-neutral-100 tabular-nums">
                      {formatTokenAmount(inv.amount, inv.tokenSymbol)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={inv.status} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-neutral-400">
                      {inv.dueDate}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedInvoice(inv)}
                          className="p-1.5 rounded text-neutral-400 hover:text-neutral-100 hover:bg-[#06110C] transition-colors"
                          title="View Invoice Details"
                          aria-label={`View details for ${inv.id}`}
                        >
                          <Eye size={14} />
                        </button>

                        <button
                          onClick={() => handleCopyLink(inv.id)}
                          className="px-2 py-1 rounded text-[11px] font-mono text-neutral-300 hover:text-neutral-100 bg-[#06110C] border border-[#171717] hover:border-[#A31C18]/60 transition-colors flex items-center gap-1"
                          title="Copy Payment Link"
                          aria-label={`Copy Payment Link for ${inv.id}`}
                        >
                          {copiedId === inv.id ? (
                            <>
                              <Check size={12} className="text-neutral-100" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => onOpenCheckout(inv.id)}
                          className="p-1.5 rounded text-neutral-400 hover:text-[#A31C18] hover:bg-[#06110C] transition-colors"
                          title="Open Payment Page"
                          aria-label={`Open checkout for ${inv.id}`}
                        >
                          <ExternalLink size={14} />
                        </button>

                        {inv.status === 'unpaid' && (
                          <button
                            onClick={() => handleCancelInvoice(inv.id)}
                            className="p-1.5 rounded text-neutral-500 hover:text-[#A31C18] hover:bg-[#06110C] transition-colors"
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
            <div className="flex items-center justify-between p-4 rounded-lg bg-[#06110C] border border-[#171717]">
              <div>
                <span className="text-[10px] uppercase font-mono text-neutral-400 block">Total Due</span>
                <span className="text-2xl font-bold font-mono text-neutral-100">
                  {formatTokenAmount(selectedInvoice.amount, selectedInvoice.tokenSymbol)}
                </span>
              </div>
              <StatusBadge status={selectedInvoice.status} />
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-3 rounded bg-[#06110C] border border-[#171717]">
                <span className="text-neutral-400 block mb-1">BILLED TO</span>
                <p className="font-bold text-neutral-100 font-sans">{selectedInvoice.customerName}</p>
                <p className="text-neutral-400">{selectedInvoice.customerEmail}</p>
              </div>
              <div className="p-3 rounded bg-[#06110C] border border-[#171717]">
                <span className="text-neutral-400 block mb-1">TERMS & TIMING</span>
                <p className="text-neutral-200">Due Date: {selectedInvoice.dueDate}</p>
                <p className="text-neutral-400">Mode: {selectedInvoice.paymentMode}</p>
              </div>
            </div>

            {/* Immutable Token & Network Snapshot */}
            <div className="p-3 rounded bg-[#06110C] border border-[#171717] text-[11px] font-mono space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-400 uppercase">LOCKED SETTLEMENT SNAPSHOT</span>
                {selectedInvoice.tokenVerificationStatus && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#171717] text-neutral-300">
                    {VERIFICATION_LABELS[selectedInvoice.tokenVerificationStatus]}
                  </span>
                )}
              </div>
              <p className="text-neutral-200">
                Network: {selectedInvoice.network || getNetworkByChainId(selectedInvoice.chainId)?.name || 'Ethereum Sepolia'} (Chain {selectedInvoice.chainId || 11155111})
              </p>
              <p className="text-neutral-300 break-all">
                Token: {selectedInvoice.tokenSymbol} · {selectedInvoice.tokenAddress} ({selectedInvoice.tokenDecimals ?? 6} decimals)
              </p>
              {selectedInvoice.recipientAddress && (
                <p className="text-neutral-400 break-all">
                  Vault: {selectedInvoice.recipientAddress}
                </p>
              )}
            </div>

            {/* Line Items Table */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300 block mb-2">
                Line Items
              </span>
              <div className="border border-[#171717] rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#06110C] text-neutral-400 font-mono text-[11px]">
                    <tr>
                      <th className="p-2.5">Item Description</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5 text-right">Unit Price</th>
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#06110C]">
                    {selectedInvoice.lineItems.map((item) => (
                      <tr key={item.id}>
                        <td className="p-2.5 text-neutral-200">{item.description}</td>
                        <td className="p-2.5 text-center font-mono text-neutral-300">{item.quantity}</td>
                        <td className="p-2.5 text-right font-mono text-neutral-300">${item.unitPrice}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-neutral-100">${item.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment Hash if Paid */}
            {selectedInvoice.paymentHash && (
              <div className="p-3 rounded bg-[#06110C] border border-[#171717] text-xs font-mono space-y-1">
                <span className="text-neutral-400 block">SETTLEMENT TRANSACTION HASH</span>
                <p className="text-neutral-200 break-all">{selectedInvoice.paymentHash}</p>
                <p className="text-neutral-400 text-[10px]">
                  Confirmed at: {selectedInvoice.paidAt ? new Date(selectedInvoice.paidAt).toLocaleString() : 'Recent'}
                </p>
              </div>
            )}

            {/* Shareable Payment Link */}
            <div className="p-3 rounded bg-[#06110C] border border-[#171717] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  SHAREABLE PAYMENT URL
                </span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {selectedInvoice.tokenSymbol} · {selectedInvoice.paymentMode === 'blockchain' ? 'Sepolia' : 'Demo'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={buildInvoicePaymentUrl(selectedInvoice.id)}
                  className="flex-1 bg-[#171717] border border-[#171717] rounded px-2.5 py-1.5 text-xs font-mono text-neutral-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopyLink(selectedInvoice.id)}
                  className="px-3 py-1.5 rounded bg-[#171717] hover:bg-[#171717]/80 border border-[#A31C18]/40 text-neutral-100 text-xs font-mono flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedId === selectedInvoice.id ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === selectedInvoice.id ? 'Copied' : 'Copy Payment Link'}</span>
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 text-xs font-mono flex items-center gap-1.5"
              >
                <Printer size={13} />
                <span>Print Invoice</span>
              </button>

              <button
                onClick={() => {
                  const id = selectedInvoice.id;
                  setSelectedInvoice(null);
                  onOpenCheckout(id);
                }}
                className="px-4 py-2 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-md"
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
              <div className="p-3 rounded bg-[#06110C] border border-[#A31C18]/50 flex items-center justify-between gap-3 text-xs text-[#A31C18]">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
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
                    className="px-2.5 py-1 rounded bg-[#A31C18] text-neutral-100 font-bold uppercase tracking-wider text-[10px] shrink-0 cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            )}

            {/* Customer Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">Customer / Organization</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Corporation"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">Customer Email</label>
                <input
                  type="email"
                  required
                  placeholder="finance@acme.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
              </div>
            </div>

            {/* Invoice Description */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">Invoice Description</label>
              <input
                type="text"
                required
                placeholder="e.g. Q3 High-Throughput Dedicated Node Deployment"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            {/* Network, Verified Token Contract & Due Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">Network</label>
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
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                >
                  {(availableNetworks.length > 0 ? availableNetworks : SUPPORTED_NETWORKS).map((net) => (
                    <option key={net.chainId} value={net.chainId}>
                      {net.shortName} ({net.chainId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">
                  Primary Settlement Token
                </label>
                <select
                  value={activeSelectedToken?.id || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedTokenId(nextId);
                    setExtraAcceptedTokenIds((prev) => prev.filter((id) => id !== nextId));
                  }}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                >
                  {selectableTokens.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.displayName} · {t.tokenType === 'native' ? 'Native' : truncateHash(t.contractAddress)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
              </div>
            </div>

            {activeSelectedToken && (
              <div className="p-2.5 rounded bg-[#06110C] border border-[#171717] text-[11px] font-mono text-neutral-400 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    Contract: <span className="text-neutral-200">{activeSelectedToken.contractAddress}</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#171717] text-neutral-300 shrink-0">
                    {VERIFICATION_LABELS[activeSelectedToken.verificationStatus]} · {activeSelectedToken.decimals} dec
                  </span>
                </div>
                {selectableTokens.length > 1 && (
                  <div className="pt-1.5 border-t border-[#171717] space-y-1">
                    <span className="text-[10px] text-neutral-400 block">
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
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#171717] text-[10px] text-neutral-200 cursor-pointer"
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
                                className="accent-[#A31C18]"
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
                <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                  Line Items
                </span>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="text-xs text-[#A31C18] hover:underline font-semibold flex items-center gap-1"
                >
                  <Plus size={13} />
                  <span>Add Line Item</span>
                </button>
              </div>

              <div className="space-y-2">
                {lineItems.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-2 bg-[#06110C] p-2 rounded border border-[#171717]">
                    <input
                      type="text"
                      placeholder="Item description"
                      value={item.description}
                      onChange={(e) => handleUpdateLineItem(item.id, 'description', e.target.value)}
                      className="flex-1 bg-transparent text-xs text-neutral-200 px-2 py-1 focus:outline-none"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => handleUpdateLineItem(item.id, 'quantity', parseInt(e.target.value) || 1)}
                      className="w-16 bg-[#171717] border border-[#171717] rounded text-center text-xs font-mono text-neutral-200 px-1 py-1"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-neutral-500">$</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Price"
                        value={item.unitPrice}
                        onChange={(e) => handleUpdateLineItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="w-24 bg-[#171717] border border-[#171717] rounded text-right text-xs font-mono text-neutral-200 px-2 py-1"
                      />
                    </div>
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLineItem(item.id)}
                        className="p-1 text-neutral-500 hover:text-[#A31C18]"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Live Line Item Calculation Total */}
              <div className="p-3 bg-[#06110C] border border-[#171717] rounded flex items-center justify-between text-xs font-mono">
                <span className="text-neutral-400">Total Calculated Invoice Amount:</span>
                <span className="text-base font-bold text-neutral-100">
                  {lineItemsTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} {selectedToken}
                </span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">Settlement Notes (Optional)</label>
              <textarea
                rows={2}
                placeholder="e.g. Transfer directly via Sepolia testnet; receipt auto-triggers webhook."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#06110C]">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 text-xs font-mono"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingInvoice}
                className="px-5 py-2 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-50 text-neutral-100 text-xs font-bold uppercase tracking-wider shadow-md cursor-pointer"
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
