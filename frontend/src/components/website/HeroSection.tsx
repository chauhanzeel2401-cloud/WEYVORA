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
    <section id="hero" className="relative min-h-[92vh] flex items-center pt-10 pb-20 overflow-hidden">
      {/* Layered Glassmorphism atmospheric refraction orbs in exact brand hues */}
      <div
        className="weyvora-orb-drift absolute -top-16 -left-24 w-[480px] h-[480px] pointer-events-none rounded-full opacity-55"
        style={{
          background: 'radial-gradient(circle, rgba(22, 134, 168, 0.42) 0%, transparent 68%)',
          filter: 'blur(72px)',
        }}
      />
      <div
        className="weyvora-orb-drift absolute top-24 -right-24 w-[420px] h-[420px] pointer-events-none rounded-full opacity-50"
        style={{
          background: 'radial-gradient(circle, rgba(139, 90, 60, 0.42) 0%, transparent 68%)',
          filter: 'blur(72px)',
        }}
      />
      <div
        className="absolute bottom-0 left-1/3 w-[380px] h-[300px] pointer-events-none rounded-full opacity-35"
        style={{
          background: 'radial-gradient(circle, rgba(215, 25, 39, 0.36) 0%, transparent 70%)',
          filter: 'blur(80px)',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Headline and Value Proposition */}
          <div className="lg:col-span-6 space-y-8 text-left">
            {/* Domain Kicker */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-md glass-surface text-[#E8F1F5] text-xs font-mono">
              <span className="w-2 h-2 rounded-full bg-[#1686A8]" />
              <span>ETHEREUM STABLECOIN INFRASTRUCTURE</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#F3F8FA] leading-[1.08] text-balance">
              Payments that move at the speed of business.
            </h1>

            {/* Supporting Copy */}
            <p className="text-base sm:text-lg text-[#E8F1F5]/82 font-normal leading-relaxed max-w-xl text-balance">
              Create invoices, collect stablecoin payments, and verify every transaction through one intelligent payment infrastructure. Built with cryptographic precision for global merchants.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={onLaunchDashboard}
                className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-3 cursor-pointer"
              >
                <span>Launch Dashboard</span>
                <ArrowRight size={15} />
              </button>

              <button
                onClick={onExplore}
                className="px-6 py-3.5 text-xs font-semibold uppercase tracking-wider rounded-lg glass-btn-ghost cursor-pointer"
              >
                Explore the Platform
              </button>
            </div>

            {/* Proof Points Strip */}
            <div className="pt-6 border-t border-white/12 grid grid-cols-3 gap-6 text-left">
              <div className="p-3 rounded-xl glass-inset">
                <p className="text-2xl font-bold text-[#F3F8FA] tabular-nums">0.00%</p>
                <p className="text-xs text-[#CDE0E8]/72 mt-0.5">Chargeback Risk</p>
              </div>
              <div className="p-3 rounded-xl glass-inset">
                <p className="text-2xl font-bold text-[#1686A8] tabular-nums">&lt; 15s</p>
                <p className="text-xs text-[#CDE0E8]/72 mt-0.5">On-Chain Settlement</p>
              </div>
              <div className="p-3 rounded-xl glass-inset">
                <p className="text-2xl font-bold text-[#F3F8FA] tabular-nums">100%</p>
                <p className="text-xs text-[#CDE0E8]/72 mt-0.5">Idempotent Records</p>
              </div>
            </div>
          </div>

          {/* Right Column: Live Payment Lifecycle Orbit Visualization */}
          <div className="lg:col-span-6 relative">
            <div className="rounded-2xl glass-surface p-6 relative overflow-hidden">
              {/* Specular edge line */}
              <div
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(22,134,168,0.9) 0%, rgba(139,90,60,0.75) 55%, rgba(215,25,39,0.75) 100%)',
                }}
              />

              {/* Header inside Visualization Card */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <WeyvoraOrbitMark size={26} />
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#F3F8FA]">
                      Payment Lifecycle Engine
                    </h2>
                    <span className="text-[10px] text-[#CDE0E8]/70 font-mono">
                      DEMO FLOW · INTERACTIVE
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-mono px-2.5 py-1 rounded-md glass-tint-teal text-[#E6F6FB]">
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
                      className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                        isActive
                          ? 'glass-tint-teal border-[#1686A8]/65'
                          : isPast
                          ? 'glass-inset border-[#8B5A3C]/45'
                          : 'bg-white/[0.04] border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isActive ? 'bg-[#D71927]' : isPast ? 'bg-[#1686A8]' : 'bg-white/25'
                          }`}
                        />
                        {isPast && <CheckCircle2 size={10} className="text-[#1686A8]" />}
                      </div>
                      <p className={`text-[10px] font-semibold truncate ${isActive ? 'text-[#F3F8FA]' : 'text-[#CDE0E8]/75'}`}>
                        {stage.name}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Interactive Stage Display */}
              <div className="p-4 rounded-xl glass-inset space-y-4">
                {activeStage === 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[#CDE0E8]/75">INVOICE SPECIFICATION</span>
                      <span className="text-xs font-mono text-[#1686A8]">INV-1049</span>
                    </div>
                    <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
                      <div>
                        <p className="text-sm font-semibold text-[#F3F8FA]">Quantum Neural Hosting (Quarterly)</p>
                        <p className="text-xs text-[#CDE0E8]/75">Bill to: Paradigm Nexus Corp</p>
                      </div>
                      <p className="text-xl font-bold font-mono text-[#F3F8FA]">18,500.00 USDC</p>
                    </div>
                    <p className="text-xs text-[#CDE0E8]/80 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-[#1686A8]" />
                      Cryptographically mapped to Merchant vault 0x71C...B820
                    </p>
                  </div>
                )}

                {activeStage === 1 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[#CDE0E8]/75">HOSTED CHECKOUT ROUTE</span>
                      <span className="text-[10px] font-mono text-[#8B5A3C]">ONE-CLICK EMBED</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/[0.06] border border-white/12 flex items-center justify-between font-mono text-xs text-[#F3F8FA]">
                      <span className="truncate">https://weyvora.pay/pay/INV-1049</span>
                      <button
                        onClick={() => {
                          setIsCopied(true);
                          setTimeout(() => setIsCopied(false), 2000);
                        }}
                        className="p-1 text-[#CDE0E8]/80 hover:text-white cursor-pointer"
                        title="Copy Checkout Link"
                      >
                        {isCopied ? <span className="text-[10px] text-[#1686A8]">Copied</span> : <Copy size={13} />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-[#CDE0E8]/75">Supports MetaMask, Coinbase & Web3 Wallets</span>
                      <button
                        onClick={() => onOpenCheckoutDemo('INV-1002')}
                        className="text-xs text-[#F3F8FA] hover:text-[#1686A8] flex items-center gap-1 font-semibold underline decoration-[#1686A8] underline-offset-2 cursor-pointer"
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
                      <span className="text-xs font-mono text-[#CDE0E8]/75">ON-CHAIN VERIFICATION PIPELINE</span>
                      <span className="text-[10px] font-mono text-[#D71927]">CONFIRMING ON SEPOLIA</span>
                    </div>
                    <div className="p-3 rounded-lg bg-white/[0.06] border border-white/12 space-y-2 text-xs font-mono">
                      <div className="flex justify-between">
                        <span className="text-[#CDE0E8]/70">Tx Hash</span>
                        <span className="text-[#F3F8FA]">0x8f2a...9f01</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#CDE0E8]/70">Token Contract</span>
                        <span className="text-[#F3F8FA]">USDC (0x1c7D...7238)</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#CDE0E8]/70">Gas Used</span>
                        <span className="text-[#F3F8FA]">48,219 units</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#CDE0E8]/80 flex items-center gap-1.5">
                      <RefreshCw size={13} className="animate-spin text-[#1686A8]" />
                      Evaluating receipt status and recipient verification rules
                    </p>
                  </div>
                )}

                {activeStage === 3 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-[#CDE0E8]/75">FINAL MERCH SETTLEMENT</span>
                      <span className="text-[10px] font-mono text-[#E6F6FB] glass-tint-teal px-2 py-0.5 rounded">
                        SETTLED
                      </span>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.06] border border-white/12">
                      <div className="w-8 h-8 rounded-full glass-tint-teal flex items-center justify-center text-[#1686A8]">
                        <CheckCircle2 size={18} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#F3F8FA]">18,500.00 USDC Credited to Merchant</p>
                        <p className="text-[11px] text-[#CDE0E8]/75">Invoice marked Paid · Accounting ledger synchronized</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#CDE0E8]/75 pt-1">
                      <span>Automated webhook dispatched</span>
                      <span className="text-[#1686A8] font-mono">200 OK</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Testnet / Demonstration Disclaimer */}
              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-[#CDE0E8]/75">
                <span className="font-mono">Demonstration state representation</span>
                <button
                  onClick={() => onOpenCheckoutDemo('INV-1001')}
                  className="text-[#F3F8FA] hover:text-[#1686A8] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Zap size={11} className="text-[#D71927]" />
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
