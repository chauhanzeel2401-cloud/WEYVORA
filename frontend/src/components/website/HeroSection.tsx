/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, RefreshCw, Copy, ExternalLink, Zap } from 'lucide-react';
import { WeyvoraOrbitMark } from '../brand/WeyvoraLogo.tsx';

interface HeroSectionProps {
  onLaunchDashboard: () => void;
  onExplore: () => void;
  onOpenCheckoutDemo: (invoiceId: string) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onLaunchDashboard,
  onExplore,
  onOpenCheckoutDemo,
}) => {
  // Live simulation state for the interactive payment lifecycle visualization
  const [activeStage, setActiveStage] = useState<0 | 1 | 2 | 3>(0);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStage((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  const stages = [
    { name: '1. Invoice Generated', detail: 'INV-1049 · 18,500 USDC' },
    { name: '2. Payment Link Shared', detail: 'weyvora.pay/l/inv-1049' },
    { name: '3. EVM Verification', detail: 'Sepolia Block #6830192' },
    { name: '4. Merchant Settled', detail: 'Instant Finality · Zero Chargebacks' },
  ];

  return (
    <section id="hero" className="relative min-h-[92vh] flex items-center pt-8 pb-16 overflow-hidden bg-atmospheric">
      {/* Subtle atmospheric radial lights strictly in #06110C, #171717, #A31C18 */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] pointer-events-none rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(163, 28, 24, 0.09) 0%, rgba(6, 17, 12, 0.4) 50%, transparent 75%)',
          filter: 'blur(70px)',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Headline and Value Proposition */}
          <div className="lg:col-span-6 space-y-8 text-left">
            {/* Domain Kicker */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#171717] border border-[#171717] text-neutral-300 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A31C18]" />
              <span>ETHEREUM STABLECOIN INFRASTRUCTURE</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-neutral-100 leading-[1.08] text-balance">
              Payments that move at the speed of business.
            </h1>

            {/* Supporting Copy */}
            <p className="text-base sm:text-lg text-neutral-300 font-normal leading-relaxed max-w-xl text-balance">
              Create invoices, collect stablecoin payments, and verify every transaction through one intelligent payment infrastructure. Built with cryptographic precision for global merchants.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={onLaunchDashboard}
                className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center gap-3 cursor-pointer shadow-xl"
                style={{
                  boxShadow: '0 8px 24px -4px rgba(163, 28, 24, 0.4)',
                }}
              >
                <span>Launch Dashboard</span>
                <ArrowRight size={15} />
              </button>

              <button
                onClick={onExplore}
                className="px-6 py-3.5 text-xs font-semibold uppercase tracking-wider text-neutral-200 bg-[#171717] hover:bg-[#171717]/80 border border-[#171717] rounded transition-all cursor-pointer"
              >
                Explore the Platform
              </button>
            </div>

            {/* Proof Points Strip (adjacent to claim) */}
            <div className="pt-6 border-t border-[#171717] grid grid-cols-3 gap-6 text-left">
              <div>
                <p className="text-2xl font-bold text-neutral-100 tabular-nums">0.00%</p>
                <p className="text-xs text-neutral-400 mt-0.5">Chargeback Risk</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-neutral-100 tabular-nums">&lt; 15s</p>
                <p className="text-xs text-neutral-400 mt-0.5">On-Chain Settlement</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-neutral-100 tabular-nums">100%</p>
                <p className="text-xs text-neutral-400 mt-0.5">Idempotent Records</p>
              </div>
            </div>
          </div>

          {/* Right Column: Live Payment Lifecycle Orbit Visualization */}
          <div className="lg:col-span-6 relative">
            <div className="rounded-xl border border-[#171717] bg-[#171717]/90 p-6 shadow-2xl relative overflow-hidden">
              {/* Header inside Visualization Card */}
              <div className="flex items-center justify-between pb-4 border-b border-[#06110C]">
                <div className="flex items-center gap-2.5">
                  <WeyvoraOrbitMark size={24} />
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                      Payment Lifecycle Engine
                    </h2>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      DEMO FLOW · INTERACTIVE
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[#06110C] text-neutral-300 border border-[#171717]">
                    Stage {activeStage + 1} of 4
                  </span>
                </div>
              </div>

              {/* Progress Flow Track with Orbit Motif */}
              <div className="grid grid-cols-4 gap-2 my-5">
                {stages.map((stage, idx) => {
                  const isActive = activeStage === idx;
                  const isPast = activeStage > idx;
                  return (
                    <button
                      key={stage.name}
                      onClick={() => setActiveStage(idx as 0 | 1 | 2 | 3)}
                      className={`text-left p-2 rounded transition-all ${
                        isActive
                          ? 'bg-[#06110C] border border-[#A31C18]/60'
                          : isPast
                          ? 'bg-[#06110C]/60 border border-[#171717]'
                          : 'bg-[#171717] border border-[#171717]/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-[#A31C18]' : isPast ? 'bg-neutral-300' : 'bg-[#171717]'}`} />
                        {isPast && <CheckCircle2 size={10} className="text-neutral-300" />}
                      </div>
                      <p className={`text-[10px] font-semibold truncate ${isActive ? 'text-neutral-100' : 'text-neutral-400'}`}>
                        {stage.name}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Interactive Stage Display */}
              <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-4">
                {activeStage === 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-neutral-400">INVOICE SPECIFICATION</span>
                      <span className="text-xs font-mono text-neutral-300">INV-1049</span>
                    </div>
                    <div className="flex items-baseline justify-between border-b border-[#171717] pb-3">
                      <div>
                        <p className="text-sm font-semibold text-neutral-100">Quantum Neural Hosting (Quarterly)</p>
                        <p className="text-xs text-neutral-400">Bill to: Paradigm Nexus Corp</p>
                      </div>
                      <p className="text-xl font-bold font-mono text-neutral-100">18,500.00 USDC</p>
                    </div>
                    <p className="text-xs text-neutral-400 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-[#A31C18]" />
                      Cryptographically mapped to Merchant vault 0x71C...B820
                    </p>
                  </div>
                )}

                {activeStage === 1 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-neutral-400">HOSTED CHECKOUT ROUTE</span>
                      <span className="text-[10px] font-mono text-neutral-300">ONE-CLICK EMBED</span>
                    </div>
                    <div className="p-2.5 rounded bg-[#171717] border border-[#171717] flex items-center justify-between font-mono text-xs text-neutral-200">
                      <span className="truncate">https://weyvora.pay/pay/INV-1049</span>
                      <button
                        onClick={() => {
                          setIsCopied(true);
                          setTimeout(() => setIsCopied(false), 2000);
                        }}
                        className="p-1 text-neutral-400 hover:text-neutral-100"
                        title="Copy Checkout Link"
                      >
                        {isCopied ? <span className="text-[10px] text-neutral-200">Copied</span> : <Copy size={13} />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-neutral-400">Supports MetaMask, Coinbase & Web3 Wallets</span>
                      <button
                        onClick={() => onOpenCheckoutDemo('INV-1002')}
                        className="text-xs text-neutral-200 hover:text-neutral-100 flex items-center gap-1 font-semibold underline decoration-[#A31C18]"
                      >
                        <span>Preview Live Checkout</span>
                        <ExternalLink size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {activeStage === 2 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-neutral-400">ON-CHAIN VERIFICATION PIPELINE</span>
                      <span className="text-[10px] font-mono text-[#A31C18]">CONFIRMING ON SEPOLIA</span>
                    </div>
                    <div className="p-3 rounded bg-[#171717] border border-[#171717] space-y-2 text-xs font-mono">
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Tx Hash</span>
                        <span className="text-neutral-200">0x8f2a...9f01</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Token Contract</span>
                        <span className="text-neutral-200">USDC (0x1c7D...7238)</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-400">Gas Used</span>
                        <span className="text-neutral-200">48,219 units</span>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-400 flex items-center gap-1.5">
                      <RefreshCw size={13} className="animate-spin text-[#A31C18]" />
                      Evaluating receipt status and recipient verification rules
                    </p>
                  </div>
                )}

                {activeStage === 3 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-neutral-400">FINAL MERCH SETTLEMENT</span>
                      <span className="text-[10px] font-mono text-neutral-200 bg-[#171717] px-2 py-0.5 rounded border border-[#171717]">
                        SETTLED
                      </span>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded bg-[#171717] border border-[#171717]">
                      <div className="w-8 h-8 rounded-full bg-[#06110C] border border-[#171717] flex items-center justify-center text-neutral-200">
                        <CheckCircle2 size={18} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-neutral-100">18,500.00 USDC Credited to Merchant</p>
                        <p className="text-[11px] text-neutral-400">Invoice marked Paid · Accounting ledger synchronized</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-neutral-400 pt-1">
                      <span>Automated webhook dispatched</span>
                      <span className="text-neutral-200 font-mono">200 OK</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Testnet / Demonstration Disclaimer */}
              <div className="mt-4 pt-3 border-t border-[#06110C] flex items-center justify-between text-[11px] text-neutral-400">
                <span className="font-mono">Demonstration state representation</span>
                <button
                  onClick={() => onOpenCheckoutDemo('INV-1001')}
                  className="text-neutral-300 hover:text-neutral-100 font-medium flex items-center gap-1"
                >
                  <Zap size={11} className="text-[#A31C18]" />
                  <span>Test Real Checkout Flow</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
