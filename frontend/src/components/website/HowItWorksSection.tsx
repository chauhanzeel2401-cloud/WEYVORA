/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { PlusCircle, Send, ShieldCheck, CheckSquare, ArrowRight } from 'lucide-react';

export const HowItWorksSection: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      index: '01',
      title: 'CREATE',
      subtitle: 'Specify Amount & Token',
      description:
        'In the merchant dashboard, generate a compliant invoice or custom payment link in seconds. Select between USDC, USDT, DAI, or Sepolia ETH, set line items, due dates, and client identifiers.',
      icon: PlusCircle,
      actionHighlight: 'Instant Invoice ID & Cryptographic Payload Generated',
    },
    {
      index: '02',
      title: 'SHARE',
      subtitle: 'Distribute Checkout URL',
      description:
        'Share the generated payment link via email, messaging, or embed it on your storefront. Customers access a dedicated, high-converting checkout interface without needing an account or proprietary app.',
      icon: Send,
      actionHighlight: 'Zero Friction · Auto-Detects MetaMask & Injected Wallets',
    },
    {
      index: '03',
      title: 'VERIFY',
      subtitle: 'Automated On-Chain Settlement',
      description:
        'Customer signs the payment transaction from their wallet. WEYVORA’s verification engine interrogates the Ethereum network, checks receipt status, validates transfer addresses, and prevents reentrancy.',
      icon: ShieldCheck,
      actionHighlight: 'EVM Block Confirmation Depth & Receipt Validation',
    },
    {
      index: '04',
      title: 'RECONCILE',
      subtitle: 'Immediate Ledger Synchrony',
      description:
        'Once confirmed, funds arrive directly in your self-custody business vault. The invoice automatically transitions to Paid, accounting records update in real time, and webhooks alert your ERP or database.',
      icon: CheckSquare,
      actionHighlight: 'Zero-Fee Direct Settlement · Complete CSV Audit Trail',
    },
  ];

  return (
    <section id="how-it-works" className="py-24 border-t border-white/10 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left">
        {/* Section Header */}
        <div className="max-w-2xl mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md glass-surface text-[#E8F1F5] text-xs font-mono mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D71927]" />
            <span>THE 4-STAGE LIFECYCLE</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#F3F8FA] tracking-tight text-balance">
            How WEYVORA orchestrates business payments.
          </h2>
          <p className="mt-4 text-base text-[#E8F1F5]/80 leading-relaxed text-balance">
            From initial bill creation to final on-chain reconciliation, every step is transparent, verifiable, and protected by smart-contract rules.
          </p>
        </div>

        {/* 4 Steps Interactive Layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const isSelected = activeStep === idx;
            return (
              <div
                key={step.title}
                onClick={() => setActiveStep(idx)}
                className={`p-6 rounded-2xl transition-all cursor-pointer relative flex flex-col justify-between ${
                  isSelected
                    ? 'glass-tint-teal border-[#1686A8]/70 shadow-2xl'
                    : 'glass-card glass-card-hover'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-mono font-bold text-[#CDE0E8]/75">
                      {step.index}
                    </span>
                    <div
                      className={`p-2.5 rounded-lg border ${
                        isSelected
                          ? 'bg-[#1686A8]/30 text-white border-[#1686A8]/55'
                          : idx === 1
                          ? 'glass-inset text-[#8B5A3C]'
                          : idx === 2
                          ? 'glass-inset text-[#D71927]'
                          : 'glass-inset text-[#1686A8]'
                      }`}
                    >
                      <Icon size={18} />
                    </div>
                  </div>

                  <h3 className="text-lg font-bold text-[#F3F8FA] tracking-wide">
                    {step.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#1686A8] mt-0.5">
                    {step.subtitle}
                  </p>
                  <p className="text-xs text-[#E8F1F5]/78 leading-relaxed mt-3">
                    {step.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/10">
                  <span className="text-[11px] font-mono text-[#E8F1F5]/85 block">
                    {step.actionHighlight}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
