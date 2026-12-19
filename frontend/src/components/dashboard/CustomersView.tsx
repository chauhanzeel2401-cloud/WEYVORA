/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Building,
  FileDown,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { Customer, Invoice } from '../../types/index.ts';
import { weyvoraStorage } from '../../services/storage.ts';
import { formatCurrency } from '../../utils/currency.ts';
import { exportCustomersToCsv } from '../../services/csvExport.ts';
import { Modal } from '../common/Modal.tsx';

interface CustomersViewProps {
  appMode?: 'demo' | 'sepolia';
}

export const CustomersView: React.FC<CustomersViewProps> = ({ appMode: propAppMode }) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [customers, setCustomers] = useState<Customer[]>(weyvoraStorage.getCustomers(activeMode));
  const [invoices, setInvoices] = useState<Invoice[]>(weyvoraStorage.getInvoices(activeMode));
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedCust, setSelectedCust] = useState<Customer | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const reloadData = () => {
    const currentMode = propAppMode || weyvoraStorage.getAppMode();
    setCustomers(weyvoraStorage.getCustomers(currentMode));
    setInvoices(weyvoraStorage.getInvoices(currentMode));
  };

  useEffect(() => {
    reloadData();
    const unsub = weyvoraStorage.subscribe(reloadData);
    return unsub;
  }, [propAppMode, activeMode]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setFormError('Please enter both name and email.');
      return;
    }

    weyvoraStorage.createCustomer(name.trim(), email.trim(), company.trim() || undefined, activeMode);
    reloadData();
    setIsCreateOpen(false);
    setName('');
    setEmail('');
    setCompany('');
    setFormError(null);
  };

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      (c.company && c.company.toLowerCase().includes(search.toLowerCase())) ||
      c.id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 text-left">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/12">
        <div>
          <h1 className="text-xl font-bold text-[#F3F8FA] tracking-tight">
            Customer Directory
          </h1>
          <p className="text-xs text-[#CDE0E8]/75 mt-0.5">
            Manage client accounts, inspect lifetime receivable totals, and examine settlement histories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => exportCustomersToCsv(filtered)}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg glass-btn-ghost flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <FileDown size={14} />
            <span>Export Customers CSV</span>
          </button>

          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative glass-surface p-3 rounded-xl">
        <Search size={14} className="absolute left-6 top-1/2 -translate-y-1/2 text-[#1686A8]" />
        <input
          type="text"
          placeholder="Search by customer name, email, or company..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 text-xs glass-input rounded-lg"
        />
      </div>

      {/* Customer Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.length === 0 ? (
          <div className="col-span-full py-16 text-center text-[#CDE0E8]/75 glass-surface rounded-2xl space-y-2">
            <p className="text-sm font-semibold text-[#F3F8FA]">
              {customers.length === 0 ? 'No customers found.' : 'No customers matching search criteria.'}
            </p>
            <p className="text-xs text-[#CDE0E8]/65">
              {customers.length === 0
                ? (activeMode === 'sepolia'
                    ? 'No customer records have been created in Sepolia mode yet.'
                    : 'No customer accounts available.')
                : 'Try adjusting your search terms.'}
            </p>
          </div>
        ) : (
          filtered.map((c) => (
            <div
              key={c.id}
              className="p-6 rounded-2xl glass-card glass-card-hover flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between pb-3 border-b border-white/10">
                  <div>
                    <h3 className="text-base font-bold text-[#F3F8FA]">{c.name}</h3>
                    <p className="text-xs text-[#CDE0E8]/75 font-mono mt-0.5">{c.email}</p>
                  </div>
                  <span className="text-[10px] font-mono text-[#1686A8] px-2 py-0.5 rounded-md glass-inset">
                    {c.id}
                  </span>
                </div>

                {c.company && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-[#E8F1F5]">
                    <Building size={13} className="text-[#8B5A3C]" />
                    <span>{c.company}</span>
                  </div>
                )}

                {/* Financial Snapshot */}
                <div className="grid grid-cols-2 gap-3 mt-4 p-3 rounded-xl glass-inset font-mono text-xs">
                  <div>
                    <span className="text-[#CDE0E8]/68 text-[10px] uppercase block">LIFETIME INVOICED</span>
                    <span className="font-bold text-[#F3F8FA] mt-0.5 block">
                      {formatCurrency(c.totalInvoiced)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#CDE0E8]/68 text-[10px] uppercase block">OUTSTANDING</span>
                    <span className={`font-bold mt-0.5 block ${c.outstanding > 0 ? 'text-[#D71927]' : 'text-[#1686A8]'}`}>
                      {formatCurrency(c.outstanding)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-[#CDE0E8]/72 font-mono text-[11px]">
                  {c.invoiceCount} invoices recorded
                </span>
                <button
                  onClick={() => setSelectedCust(c)}
                  className="px-3 py-1.5 rounded-lg glass-btn-ghost text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Eye size={13} />
                  <span>Examine Ledger</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selectedCust && (
        <Modal
          isOpen={Boolean(selectedCust)}
          onClose={() => setSelectedCust(null)}
          title={`Customer Ledger: ${selectedCust.name}`}
          subtitle={`Account ID: ${selectedCust.id} · Member since ${new Date(selectedCust.createdAt).toLocaleDateString()}`}
          maxWidth="2xl"
        >
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-3 font-mono text-xs">
              <div className="p-3 rounded-xl glass-inset">
                <span className="text-[#CDE0E8]/70 text-[10px] uppercase block">Total Billed</span>
                <span className="font-bold text-[#F3F8FA] text-sm mt-1 block">
                  {formatCurrency(selectedCust.totalInvoiced)}
                </span>
              </div>
              <div className="p-3 rounded-xl glass-inset">
                <span className="text-[#CDE0E8]/70 text-[10px] uppercase block">Total Settled</span>
                <span className="font-bold text-[#1686A8] text-sm mt-1 block">
                  {formatCurrency(selectedCust.totalPaid)}
                </span>
              </div>
              <div className="p-3 rounded-xl glass-inset">
                <span className="text-[#CDE0E8]/70 text-[10px] uppercase block">Outstanding</span>
                <span className={`font-bold text-sm mt-1 block ${selectedCust.outstanding > 0 ? 'text-[#D71927]' : 'text-[#F3F8FA]'}`}>
                  {formatCurrency(selectedCust.outstanding)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#F3F8FA] mb-2">
                Invoices for this Customer
              </h4>
              <div className="divide-y divide-white/10 rounded-xl glass-inset overflow-hidden text-xs font-mono">
                {invoices
                  .filter((i) => i.customerId === selectedCust.id)
                  .map((inv) => (
                    <div key={inv.id} className="p-3 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#F3F8FA]">{inv.id}</span>
                        <p className="text-[11px] text-[#CDE0E8]/75 font-sans mt-0.5 truncate max-w-sm">
                          {inv.description}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-[#F3F8FA]">
                          {inv.amount} {inv.tokenSymbol}
                        </span>
                        <span className="block text-[10px] uppercase text-[#1686A8]">
                          {inv.status}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Customer Modal */}
      {isCreateOpen && (
        <Modal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title="Add New Customer Account"
          subtitle="Record client metadata for billing attribution and invoice generation"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-lg glass-tint-crimson flex items-center gap-2 text-xs text-[#FFDCE0]">
                <AlertCircle size={15} className="shrink-0 text-[#D71927]" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Full Name / Contact Person *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Satoshi Nakamoto"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                placeholder="client@organization.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Company / Organization (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. NextGen Web3 DAO"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-xs text-[#CDE0E8]/75 hover:text-[#F3F8FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary cursor-pointer"
              >
                Create Account
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
