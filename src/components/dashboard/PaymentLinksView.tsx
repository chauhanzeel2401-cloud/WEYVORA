/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Link as LinkIcon,
  Copy,
  ExternalLink,
  Power,
  Check,
  AlertCircle,
  Coins,
  Search,
} from 'lucide-react';
import { PaymentLink, SupportedTokenSymbol } from '../../types/index.ts';
import { weyvoraStorage, SUPPORTED_TOKENS } from '../../services/storage.ts';
import { formatCurrency, formatTokenAmount } from '../../utils/currency.ts';
import { buildPaymentLinkUrl } from '../../utils/routing.ts';
import { Modal } from '../common/Modal.tsx';

interface PaymentLinksViewProps {
  appMode?: 'demo' | 'sepolia';
  onOpenCheckout: (linkId: string) => void;
}

export const PaymentLinksView: React.FC<PaymentLinksViewProps> = ({
  appMode: propAppMode,
  onOpenCheckout,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [links, setLinks] = useState<PaymentLink[]>(weyvoraStorage.getPaymentLinks(activeMode));
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<string>('250');
  const [allowCustomAmount, setAllowCustomAmount] = useState(false);
  const [selectedToken, setSelectedToken] = useState<SupportedTokenSymbol>('USDC');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setLinks(weyvoraStorage.getPaymentLinks(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  const handleCopy = (id: string) => {
    const url = buildPaymentLinkUrl(id);
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleActive = (id: string) => {
    weyvoraStorage.togglePaymentLink(id, activeMode);
    reloadData();
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setFormError('Please provide a title and description.');
      return;
    }
    const numAmount = parseFloat(amount) || 0;
    if (!allowCustomAmount && numAmount <= 0) {
      setFormError('Please specify an amount greater than zero.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await weyvoraStorage.createPaymentLinkAsync(
        {
          title: title.trim(),
          description: description.trim(),
          amount: allowCustomAmount ? 0 : numAmount,
          allowCustomAmount,
          tokenSymbol: selectedToken,
          isActive: true,
        },
        activeMode
      );

      reloadData();
      setIsCreateOpen(false);
      setTitle('');
      setDescription('');
      setFormError(null);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save payment link to shared ledger.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredLinks = links.filter(
    (l) =>
      l.title.toLowerCase().includes(search.toLowerCase()) ||
      l.id.toLowerCase().includes(search.toLowerCase()) ||
      l.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 text-left">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#171717]">
        <div>
          <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
            Shareable Payment Links
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Instant reusable checkout URLs for e-commerce, donations, and direct customer billing.
          </p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
        >
          <Plus size={14} />
          <span>Create Payment Link</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative bg-[#171717] p-3 rounded-lg border border-[#171717]">
        <Search size={14} className="absolute left-6 top-1/2 -translate-y-1/2 text-neutral-400" />
        <input
          type="text"
          placeholder="Search links by title, ID, or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-1.5 text-xs bg-[#06110C] border border-[#171717] rounded text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-[#A31C18]"
        />
      </div>

      {/* Links Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredLinks.length === 0 ? (
          <div className="col-span-full py-16 text-center text-neutral-400 bg-[#171717] rounded-xl border border-[#171717] space-y-2">
            <p className="text-sm font-semibold text-neutral-300">
              {links.length === 0 ? 'No payment links created yet.' : 'No payment links matching search.'}
            </p>
            <p className="text-xs text-neutral-500">
              {links.length === 0
                ? (activeMode === 'sepolia'
                    ? 'Generate a direct checkout link for Sepolia testnet collections.'
                    : 'Create your first demo payment link.')
                : 'Try adjusting your search criteria.'}
            </p>
          </div>
        ) : (
          filteredLinks.map((link) => (
            <div
              key={link.id}
              className={`p-6 rounded-xl border flex flex-col justify-between transition-all ${
                link.isActive
                  ? 'bg-[#171717] border-[#171717] shadow-xl'
                  : 'bg-[#06110C] border-[#171717] opacity-60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#06110C]">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-neutral-300">{link.id}</span>
                    <span
                      className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded ${
                        link.isActive
                          ? 'bg-[#06110C] text-neutral-200 border border-[#171717]'
                          : 'bg-[#171717] text-neutral-500'
                      }`}
                    >
                      {link.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <button
                    onClick={() => handleToggleActive(link.id)}
                    title={link.isActive ? 'Deactivate link' : 'Activate link'}
                    className={`p-1.5 rounded transition-colors ${
                      link.isActive ? 'text-neutral-300 hover:text-[#A31C18]' : 'text-neutral-500 hover:text-neutral-200'
                    }`}
                  >
                    <Power size={14} />
                  </button>
                </div>

                <div className="mt-4">
                  <h3 className="text-base font-bold text-neutral-100">{link.title}</h3>
                  <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                    {link.description}
                  </p>
                </div>

                <div className="mt-5 p-3 rounded bg-[#06110C] border border-[#171717] flex items-baseline justify-between font-mono">
                  <span className="text-xs text-neutral-400">Target Amount</span>
                  <span className="text-sm font-bold text-neutral-100">
                    {link.allowCustomAmount ? 'Customer Chooses' : `${link.amount} ${link.tokenSymbol}`}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-neutral-400">
                  <span>{link.timesUsed} settlements</span>
                  <span>{link.totalCollected} {link.tokenSymbol} total</span>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#06110C] flex items-center justify-between gap-2">
                <button
                  onClick={() => handleCopy(link.id)}
                  className="flex-1 py-1.5 px-3 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 text-xs font-mono flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copiedId === link.id ? <Check size={13} className="text-neutral-200" /> : <Copy size={13} />}
                  <span>{copiedId === link.id ? 'URL Copied' : 'Copy Link'}</span>
                </button>

                <button
                  onClick={() => onOpenCheckout(link.id)}
                  className="py-1.5 px-3 rounded bg-[#171717] border border-[#171717] text-neutral-200 hover:text-[#A31C18] text-xs font-mono flex items-center gap-1 transition-colors"
                  title="Preview Checkout"
                >
                  <span>Checkout</span>
                  <ExternalLink size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Modal */}
      {isCreateOpen && (
        <Modal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title="Create New Shareable Payment Link"
          subtitle="Generate a standalone checkout URL for instant crypto collections"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded bg-[#06110C] border border-[#A31C18]/50 flex items-center gap-2 text-xs text-[#A31C18]">
                <AlertCircle size={15} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Link Purpose / Item Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Enterprise Consultation Deposit"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Description / Terms *
              </label>
              <textarea
                rows={2}
                required
                placeholder="Brief summary of deliverables or terms of payment..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">
                  Settlement Token
                </label>
                <select
                  value={selectedToken}
                  onChange={(e) => setSelectedToken(e.target.value as SupportedTokenSymbol)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                >
                  {SUPPORTED_TOKENS.map((token) => (
                    <option key={token.symbol} value={token.symbol}>
                      {token.name} ({token.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1">
                  Target Fixed Amount
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={allowCustomAmount}
                  placeholder="250.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18] ${
                    allowCustomAmount ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="customAmountToggle"
                checked={allowCustomAmount}
                onChange={(e) => setAllowCustomAmount(e.target.checked)}
                className="rounded accent-[#A31C18]"
              />
              <label htmlFor="customAmountToggle" className="text-xs text-neutral-300 cursor-pointer">
                Allow customer to choose payment amount (e.g., donations or flexible contributions)
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-xs text-neutral-400 hover:text-neutral-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-50 rounded transition-all cursor-pointer shadow-md"
              >
                {isSubmitting ? 'Saving...' : 'Create Link'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
