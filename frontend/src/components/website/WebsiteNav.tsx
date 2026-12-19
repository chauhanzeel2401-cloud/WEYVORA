/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { WeyvoraLogo } from '../brand/WeyvoraLogo.tsx';
import { weyvoraStorage } from '../../services/storage.ts';
import { ArrowRight, Menu, X, Shield, Terminal, ArrowUpRight } from 'lucide-react';

interface WebsiteNavProps {
  onOpenDashboard: () => void;
  onOpenAuth: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const WebsiteNav: React.FC<WebsiteNavProps> = ({
  onOpenDashboard,
  onOpenAuth,
  onNavigateSection,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState<string | null>(
    weyvoraStorage.getAuthenticatedEmail()
  );

  useEffect(() => {
    setAuthEmail(weyvoraStorage.getAuthenticatedEmail());
    return weyvoraStorage.subscribe(() => {
      setAuthEmail(weyvoraStorage.getAuthenticatedEmail());
    });
  }, []);

  const handleNavClick = (id: string) => {
    setMobileMenuOpen(false);
    onNavigateSection(id);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b glass-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-8">
        {/* Brand Zone */}
        <button
          onClick={() => handleNavClick('hero')}
          className="flex items-center gap-2 text-left focus:outline-none cursor-pointer"
          aria-label="WEYVORA Home"
        >
          <WeyvoraLogo size="sm" />
        </button>

        {/* Desktop Nav Links - Single Line Contract */}
        <nav className="hidden md:flex items-center gap-7 text-xs uppercase tracking-wider font-medium text-[#E8F1F5]/80">
          <button
            onClick={() => handleNavClick('capabilities')}
            className="hover:text-[#F3F8FA] transition-colors whitespace-nowrap py-1 cursor-pointer"
          >
            Capabilities
          </button>
          <button
            onClick={() => handleNavClick('how-it-works')}
            className="hover:text-[#F3F8FA] transition-colors whitespace-nowrap py-1 cursor-pointer"
          >
            How It Works
          </button>
          <button
            onClick={() => handleNavClick('developers')}
            className="hover:text-[#F3F8FA] transition-colors whitespace-nowrap py-1 cursor-pointer flex items-center gap-1.5"
          >
            <Terminal size={12} className="text-[#1686A8]" />
            <span>Developers</span>
          </button>
          <button
            onClick={() => handleNavClick('security')}
            className="hover:text-[#F3F8FA] transition-colors whitespace-nowrap py-1 cursor-pointer flex items-center gap-1.5"
          >
            <Shield size={12} className="text-[#8B5A3C]" />
            <span>Security</span>
          </button>
        </nav>

        {/* Primary CTA Zone */}
        <div className="hidden sm:flex items-center gap-3 shrink-0">
          <button
            onClick={onOpenAuth}
            className="px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#E8F1F5] hover:text-white rounded-lg glass-btn-ghost transition-colors max-w-[180px] truncate cursor-pointer"
            title={authEmail ? `Signed in as ${authEmail}` : 'Sign in with Google'}
          >
            {authEmail ? authEmail : 'Sign In'}
          </button>
          <button
            onClick={onOpenDashboard}
            className="px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center gap-2 cursor-pointer"
          >
            <span>Launch Dashboard</span>
            <ArrowRight size={13} />
          </button>
        </div>

        {/* Mobile Hamburger */}
        <div className="flex md:hidden items-center gap-2">
          <button
            onClick={onOpenDashboard}
            className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary cursor-pointer"
          >
            Dashboard
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-[#E8F1F5] hover:text-white rounded-lg glass-btn-ghost cursor-pointer"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-white/12 glass-modal px-6 py-6 space-y-4">
          <button
            onClick={() => handleNavClick('capabilities')}
            className="block w-full text-left text-sm font-medium text-[#E8F1F5] hover:text-white py-2 border-b border-white/10"
          >
            Capabilities
          </button>
          <button
            onClick={() => handleNavClick('how-it-works')}
            className="block w-full text-left text-sm font-medium text-[#E8F1F5] hover:text-white py-2 border-b border-white/10"
          >
            How It Works
          </button>
          <button
            onClick={() => handleNavClick('developers')}
            className="block w-full text-left text-sm font-medium text-[#E8F1F5] hover:text-white py-2 border-b border-white/10"
          >
            Developer API & Contracts
          </button>
          <button
            onClick={() => handleNavClick('security')}
            className="block w-full text-left text-sm font-medium text-[#E8F1F5] hover:text-white py-2 border-b border-white/10"
          >
            Security & Auditing
          </button>
          <div className="pt-2 flex flex-col gap-3">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAuth();
              }}
              className="w-full py-2.5 text-center text-xs font-semibold uppercase tracking-wider rounded-lg glass-btn-ghost truncate px-3"
            >
              {authEmail ? authEmail : 'Sign In'}
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenDashboard();
              }}
              className="w-full py-2.5 text-center text-xs font-bold uppercase tracking-wider rounded-lg glass-btn-primary flex items-center justify-center gap-2"
            >
              <span>Launch Dashboard</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
