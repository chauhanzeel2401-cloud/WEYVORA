/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FileText,
  Link as LinkIcon,
  Coins,
  ShieldCheck,
  RotateCcw,
  BarChart3,
  Code2,
  CheckCircle,
  ArrowRight,
  Clock,
  Sparkles,
} from 'lucide-react';

interface CapabilitiesSectionProps {
  onOpenDashboardTab: (tab: string) => void;
}

export const CapabilitiesSection: React.FC<CapabilitiesSectionProps> = ({ onOpenDashboardTab }) => {
  const [selectedCap, setSelectedCap] = useState<number>(0);

  const capabilities = [
    {
      id: 'invoices',
      tabKey: 'invoices',
      title: 'Precision Invoices',
      subtitle: 'B2B billing with programmatic line items & real-time settlement monitoring',
      icon: FileText,
      description:
        'Generate structured digital invoices with multiple line items, tax specifications, and exact stablecoin settlement amounts. Every invoice is bound to a cryptographic reference that monitors on-chain transactions automatically.',
      preview: {
        badge: 'INV-1002 · 8,400 USDC',
        metric1: 'Status: Unpaid',
        metric2: 'Due: 5 Days',
        details: 'Automated receipt generation upon confirmation with zero chargeback risk.',
      },
    },
    {
      id: 'payment-links',
      tabKey: 'payment-links',
      title: 'Dynamic Payment Links',
      subtitle: 'Shareable URLs for one-time settlements, deposits, or open-ended contributions',
      icon: LinkIcon,
      description:
        'Create instant, shareable payment links that work anywhere. Configure fixed prices or let your customers input custom contribution amounts in USDC, USDT, or DAI. Deactivate links on demand or set strict expiration dates.',
      preview: {
        badge: 'PLK-9001 · 499 USDC',
        metric1: '14 Settlements Completed',
        metric2: '6,986 USDC Collected',
        details: 'Hosted responsive payment page with instant Web3 wallet auto-detection.',
      },
    },
    {
      id: 'checkout',
      tabKey: 'invoices',
      title: 'Stablecoin Checkout',
      subtitle: 'Streamlined Web3 payments supporting Ethereum Sepolia and ERC-20 tokens',
      icon: Coins,
      description:
        'Deliver a friction-free payment experience. Customers connect their preferred wallet (MetaMask, Coinbase Wallet, WalletConnect) and approve token settlement directly on-chain without volatile currency conversion fees.',
      preview: {
        badge: 'Zero Slippage · 1:1 Peg',
        metric1: 'Tokens: USDC, USDT, DAI',
        metric2: 'Gas Optimization: ~48k gwei',
        details: 'Eliminates cross-border credit card processing delays and 3-5% interchange fees.',
      },
    },
    {
      id: 'verification',
      tabKey: 'transactions',
      title: 'On-Chain Verification Service',
      subtitle: 'Idempotent transaction monitoring that queries EVM block receipts directly',
      icon: ShieldCheck,
      description:
        'Never trust a client-side button click. WEYVORA’s verification service queries node providers directly to validate recipient addresses, token contract authenticity, block confirmation depth, and execution success.',
      preview: {
        badge: 'Idempotent EVM Prober',
        metric1: 'Block Confirmations: 12+',
        metric2: 'RPC: Ethereum Sepolia',
        details: 'Protects against double-spending and unconfirmed zero-gas transactions.',
      },
    },
    {
      id: 'refunds',
      tabKey: 'refunds',
      title: 'Verifiable Refund Management',
      subtitle: 'Merchant-authorized full and partial refunds with audited ledger tracking',
      icon: RotateCcw,
      description:
        'Execute transparent refunds with strict validation. WEYVORA enforces maximum refundable amounts, prevents double refunds, and records cryptographic transaction hashes for comprehensive accounting balance sheets.',
      preview: {
        badge: 'REF-501 · 1,500 USDT',
        metric1: 'Type: Partial SLA Credit',
        metric2: 'Authorization: Merchant Sig',
        details: 'A refund on blockchain is a verifiable outgoing transfer linked to the original payment.',
      },
    },
    {
      id: 'analytics',
      tabKey: 'analytics',
      title: 'Merchant Analytics & Accounting',
      subtitle: 'Comprehensive payment volume trends, completion rates, and CSV ledger exports',
      icon: BarChart3,
      description:
        'Gain full visibility into your cash flow. Track payment volume across timeframes, examine completion rates, filter outstanding invoices, and export GAAP-compatible CSV files for seamless bookkeeper reconciliation.',
      preview: {
        badge: 'Real-Time Telemetry',
        metric1: 'Volume: $103,400',
        metric2: 'Completion: 87.5%',
        details: 'One-click CSV exports for Invoices, Transactions, Refunds, and Customers.',
      },
    },
    {
      id: 'developers',
      tabKey: 'developer-settings',
      title: 'Developer Integration SDK',
      subtitle: 'Embeddable checkout modal, Webhook event subscriptions, and Solidity gateway',
      icon: Code2,
      description:
        'Integrate WEYVORA into any modern web application with just a few lines of JavaScript. Subscribe to signed webhooks, query REST endpoints, or deploy our audited Solidity payment contract directly via Remix.',
      preview: {
        badge: 'Weyvora.checkout({ id })',
        metric1: 'HMAC Webhook Signatures',
        metric2: 'Solidity 0.8.20 Contract',
        details: 'Comprehensive testnet setup and interactive API playground.',
      },
    },
  ];

  return (
    <section id="capabilities" className="py-24 border-t border-white/10 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-16 text-left">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md glass-surface text-[#E8F1F5] text-xs font-mono mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8B5A3C]" />
            <span>CORE ARCHITECTURE</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#F3F8FA] tracking-tight text-balance">
            Seven unified capabilities. One enterprise payment foundation.
          </h2>
          <p className="mt-4 text-base text-[#E8F1F5]/80 leading-relaxed text-balance">
            Engineered from first principles for digital businesses, independent contractors, and e-commerce platforms that demand cryptographic settlement certainty.
          </p>
        </div>

        {/* Distinctive Asymmetric Layout: Left selector column + Right interactive showcase container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Navigation Buttons */}
          <div className="lg:col-span-5 space-y-2.5">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon;
              const isSelected = selectedCap === idx;
              return (
                <button
                  key={cap.id}
                  onClick={() => setSelectedCap(idx)}
                  className={`w-full text-left p-4 rounded-xl transition-all flex items-start gap-4 cursor-pointer ${
                    isSelected
                      ? 'glass-tint-teal border-[#1686A8]/65 shadow-lg'
                      : 'glass-card hover:border-white/25 text-[#CDE0E8]'
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg mt-0.5 shrink-0 border ${
                      isSelected
                        ? 'bg-[#1686A8]/25 text-[#F3F8FA] border-[#1686A8]/50'
                        : 'glass-inset text-[#1686A8]'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3
                        className={`text-sm font-semibold truncate ${
                          isSelected ? 'text-[#F3F8FA]' : 'text-[#E8F1F5]'
                        }`}
                      >
                        {cap.title}
                      </h3>
                      <span className="text-[10px] font-mono text-[#CDE0E8]/60">0{idx + 1}</span>
                    </div>
                    <p className="text-xs text-[#CDE0E8]/75 line-clamp-1 mt-0.5">
                      {cap.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Selected Deep Showcase Container */}
          <div className="lg:col-span-7 glass-surface rounded-2xl p-8 relative overflow-hidden">
            {/* Ambient dual-tone refraction glow */}
            <div
              className="absolute -top-24 -right-24 w-72 h-72 rounded-full pointer-events-none opacity-35"
              style={{
                background: 'radial-gradient(circle, rgba(22, 134, 168, 0.5) 0%, transparent 70%)',
              }}
            />
            <div
              className="absolute -bottom-28 -left-20 w-64 h-64 rounded-full pointer-events-none opacity-25"
              style={{
                background: 'radial-gradient(circle, rgba(139, 90, 60, 0.55) 0%, transparent 70%)',
              }}
            />

            {(() => {
              const active = capabilities[selectedCap];
              const Icon = active.icon;
              return (
                <div className="space-y-6 relative z-10 text-left">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl glass-tint-teal text-[#F3F8FA]">
                        <Icon size={24} />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-[#F3F8FA]">
                          {active.title}
                        </h3>
                        <p className="text-xs text-[#CDE0E8]/72 font-mono mt-0.5">
                          CAPABILITY 0{selectedCap + 1} // ARCHITECTURE
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono px-3 py-1 rounded-md glass-inset text-[#E8F1F5]">
                      {active.preview.badge}
                    </span>
                  </div>

                  <p className="text-sm text-[#E8F1F5]/85 leading-relaxed">
                    {active.description}
                  </p>

                  {/* Surface metric preview card */}
                  <div className="p-5 rounded-xl glass-inset space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-lg bg-white/[0.05] border border-white/12">
                        <span className="text-[10px] uppercase font-mono text-[#CDE0E8]/70 block">Metric A</span>
                        <span className="text-sm font-bold text-[#F3F8FA] font-mono mt-1 block">
                          {active.preview.metric1}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-lg bg-white/[0.05] border border-white/12">
                        <span className="text-[10px] uppercase font-mono text-[#CDE0E8]/70 block">Metric B</span>
                        <span className="text-sm font-bold text-[#1686A8] font-mono mt-1 block">
                          {active.preview.metric2}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#CDE0E8]/80 border-t border-white/10 pt-3 flex items-center gap-2">
                      <CheckCircle size={14} className="text-[#1686A8] shrink-0" />
                      <span>{active.preview.details}</span>
                    </p>
                  </div>

                  {/* Action Link into Merchant Dashboard */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#CDE0E8]/72">
                      Demonstrated in live merchant workspace
                    </span>
                    <button
                      onClick={() => onOpenDashboardTab(active.tabKey)}
                      className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-2 cursor-pointer"
                    >
                      <span>Open {active.title}</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </section>
  );
};
