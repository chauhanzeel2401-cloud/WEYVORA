/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { WeyvoraLogo } from '../brand/WeyvoraLogo.tsx';
import { ShieldAlert, Terminal, FileCode2, ArrowUpRight } from 'lucide-react';

interface WebsiteFooterProps {
  onOpenDashboard: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const WebsiteFooter: React.FC<WebsiteFooterProps> = ({
  onOpenDashboard,
  onNavigateSection,
}) => {
  return (
    <footer className="border-t glass-nav text-[#CDE0E8]/75 py-16 text-left">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand & Purpose */}
          <div className="md:col-span-5 space-y-4">
            <WeyvoraLogo size="sm" />
            <p className="text-xs text-[#CDE0E8]/75 leading-relaxed max-w-sm">
              WEYVORA is an enterprise stablecoin payment infrastructure built for Ethereum. Streamlining invoice creation, customer checkout, on-chain verification, and merchant ledger reconciliation.
            </p>
            <div className="pt-2">
              <span className="text-[11px] font-mono text-[#E8F1F5] inline-flex items-center gap-2 px-3 py-1 rounded-md glass-inset">
                <span className="w-2 h-2 rounded-full bg-[#1686A8]" />
                <span>Primary Testnet Target: Ethereum Sepolia (11155111)</span>
              </span>
            </div>
          </div>

          {/* Links: Platform */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold text-[#F3F8FA] uppercase tracking-wider font-mono">
              Platform
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Invoicing Engine
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Payment Links
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Verification Service
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Refund Escrow
                </button>
              </li>
            </ul>
          </div>

          {/* Links: Developers */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold text-[#F3F8FA] uppercase tracking-wider font-mono">
              Developers
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Checkout SDK
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  REST API Spec
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Solidity Contract
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-[#1686A8] transition-colors cursor-pointer"
                >
                  Sepolia RPC Setup
                </button>
              </li>
            </ul>
          </div>

          {/* Actions & Launch */}
          <div className="md:col-span-3 space-y-4">
            <h4 className="text-xs font-semibold text-[#F3F8FA] uppercase tracking-wider font-mono">
              Merchant Access
            </h4>
            <p className="text-xs text-[#CDE0E8]/75">
              Access the merchant dashboard with complete interactive invoice creation, payments, and simulated checkout.
            </p>
            <button
              onClick={onOpenDashboard}
              className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center justify-center gap-2 w-full cursor-pointer"
            >
              <span>Open Merchant Workspace</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>

        {/* Testnet & Academic Disclosure Strip */}
        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#CDE0E8]/70">
          <div className="flex items-center gap-2">
            <ShieldAlert size={14} className="text-[#D71927] shrink-0" />
            <span>
              Academic Project & Ethereum Sepolia Testnet Implementation. Real Mainnet funds are not accepted.
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-[#CDE0E8]/65">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#1686A8]" />
              <span className="w-2 h-2 rounded-full bg-[#D71927]" />
              <span className="w-2 h-2 rounded-full bg-[#8B5A3C]" />
            </span>
            <span>&copy; {new Date().getFullYear()} WEYVORA Infrastructure. Strictly 3-Color Design System.</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
