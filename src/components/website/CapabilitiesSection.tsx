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
    <section id="capabilities" className="py-24 border-t border-[#171717] bg-[#06110C] relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-16 text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#171717] border border-[#171717] text-neutral-300 text-xs font-mono mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A31C18]" />
            <span>CORE ARCHITECTURE</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-neutral-100 tracking-tight text-balance">
            Seven unified capabilities. One enterprise payment foundation.
          </h2>
          <p className="mt-4 text-base text-neutral-300 leading-relaxed text-balance">
            Engineered from first principles for digital businesses, independent contractors, and e-commerce platforms that demand cryptographic settlement certainty.
          </p>
        </div>

        {/* Distinctive Asymmetric Layout: Left selector column + Right interactive showcase container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Navigation Buttons */}
          <div className="lg:col-span-5 space-y-2">
            {capabilities.map((cap, idx) => {
              const Icon = cap.icon;
              const isSelected = selectedCap === idx;
              return (
                <button
                  key={cap.id}
                  onClick={() => setSelectedCap(idx)}
                  className={`w-full text-left p-4 rounded-lg transition-all flex items-start gap-4 border cursor-pointer ${
                    isSelected
                      ? 'bg-[#171717] border-[#A31C18]/60 shadow-lg'
                      : 'bg-[#06110C] border-[#171717] hover:bg-[#171717]/50 text-neutral-400'
                  }`}
                >
                  <div
                    className={`p-2 rounded mt-0.5 shrink-0 ${
                      isSelected ? 'bg-[#06110C] text-[#A31C18] border border-[#A31C18]/40' : 'bg-[#171717] text-neutral-400'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3
                        className={`text-sm font-semibold truncate ${
                          isSelected ? 'text-neutral-100' : 'text-neutral-300'
                        }`}
                      >
                        {cap.title}
                      </h3>
                      <span className="text-[10px] font-mono text-neutral-500">0{idx + 1}</span>
                    </div>
                    <p className="text-xs text-neutral-400 line-clamp-1 mt-0.5">
                      {cap.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Selected Deep Showcase Container */}
          <div className="lg:col-span-7 bg-[#171717] border border-[#171717] rounded-xl p-8 shadow-2xl relative overflow-hidden">
            {/* Background ambient crimson accent glow */}
            <div
              className="absolute -top-24 -right-24 w-72 h-72 rounded-full pointer-events-none opacity-20"
              style={{
                background: 'radial-gradient(circle, #A31C18 0%, transparent 70%)',
              }}
            />

            {(() => {
              const active = capabilities[selectedCap];
              const Icon = active.icon;
              return (
                <div className="space-y-6 relative z-10 text-left">
                  <div className="flex items-center justify-between border-b border-[#06110C] pb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded bg-[#06110C] border border-[#171717] text-[#A31C18]">
                        <Icon size={24} />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-neutral-100">
                          {active.title}
                        </h3>
                        <p className="text-xs text-neutral-400 font-mono mt-0.5">
                          CAPABILITY 0{selectedCap + 1} // ARCHITECTURE
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono px-3 py-1 rounded bg-[#06110C] text-neutral-300 border border-[#171717]">
                      {active.preview.badge}
                    </span>
                  </div>

                  <p className="text-sm text-neutral-300 leading-relaxed">
                    {active.description}
                  </p>

                  {/* Surface metric preview card */}
                  <div className="p-5 rounded-lg bg-[#06110C] border border-[#171717] space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-3 rounded bg-[#171717] border border-[#171717]">
                        <span className="text-[10px] uppercase font-mono text-neutral-400 block">Metric A</span>
                        <span className="text-sm font-bold text-neutral-100 font-mono mt-1 block">
                          {active.preview.metric1}
                        </span>
                      </div>
                      <div className="p-3 rounded bg-[#171717] border border-[#171717]">
                        <span className="text-[10px] uppercase font-mono text-neutral-400 block">Metric B</span>
                        <span className="text-sm font-bold text-neutral-100 font-mono mt-1 block">
                          {active.preview.metric2}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-400 border-t border-[#171717] pt-3 flex items-center gap-2">
                      <CheckCircle size={14} className="text-[#A31C18] shrink-0" />
                      <span>{active.preview.details}</span>
                    </p>
                  </div>

                  {/* Action Link into Merchant Dashboard */}
                  <div className="pt-2 flex items-center justify-between">
                    <span className="text-xs text-neutral-400">
                      Demonstrated in live merchant workspace
                    </span>
                    <button
                      onClick={() => onOpenDashboardTab(active.tabKey)}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-2 cursor-pointer shadow-md"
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
