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
    <footer className="border-t border-[#171717] bg-[#06110C] text-neutral-400 py-16 text-left">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand & Purpose */}
          <div className="md:col-span-5 space-y-4">
            <WeyvoraLogo size="sm" />
            <p className="text-xs text-neutral-400 leading-relaxed max-w-sm">
              WEYVORA is an enterprise stablecoin payment infrastructure built for Ethereum. Streamlining invoice creation, customer checkout, on-chain verification, and merchant ledger reconciliation.
            </p>
            <div className="pt-2">
              <span className="text-[11px] font-mono text-neutral-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#A31C18]" />
                <span>Primary Testnet Target: Ethereum Sepolia (11155111)</span>
              </span>
            </div>
          </div>

          {/* Links: Platform */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider font-mono">
              Platform
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Invoicing Engine
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Payment Links
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Verification Service
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('capabilities')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Refund Escrow
                </button>
              </li>
            </ul>
          </div>

          {/* Links: Developers */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider font-mono">
              Developers
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Checkout SDK
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  REST API Spec
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Solidity Contract
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigateSection('developers')}
                  className="hover:text-neutral-100 transition-colors"
                >
                  Sepolia RPC Setup
                </button>
              </li>
            </ul>
          </div>

          {/* Actions & Launch */}
          <div className="md:col-span-3 space-y-4">
            <h4 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider font-mono">
              Merchant Access
            </h4>
            <p className="text-xs text-neutral-400">
              Access the merchant dashboard with complete interactive invoice creation, payments, and simulated checkout.
            </p>
            <button
              onClick={onOpenDashboard}
              className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all flex items-center justify-center gap-2 w-full"
            >
              <span>Open Merchant Workspace</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>

        {/* Testnet & Academic Disclosure Strip */}
        <div className="mt-12 pt-8 border-t border-[#171717] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-neutral-400">
          <div className="flex items-center gap-2 text-neutral-400">
            <ShieldAlert size={14} className="text-[#A31C18] shrink-0" />
            <span>
              Academic Project & Ethereum Sepolia Testnet Implementation. Real Mainnet funds are not accepted.
            </span>
          </div>
          <div className="font-mono text-[11px] text-neutral-500">
            &copy; {new Date().getFullYear()} WEYVORA Infrastructure. Strictly 3-Color Design System.
          </div>
        </div>
      </div>
    </footer>
  );
};
