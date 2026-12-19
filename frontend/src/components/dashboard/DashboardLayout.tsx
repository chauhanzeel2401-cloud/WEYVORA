/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Link as LinkIcon,
  CreditCard,
  Users,
  RotateCcw,
  BarChart3,
  Terminal,
  Settings,
  Bell,
  Wallet,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Shield,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { WeyvoraLogo, WeyvoraOrbitMark } from '../brand/WeyvoraLogo.tsx';
import { weyvoraStorage } from '../../services/storage.ts';
import { weyvoraWallet, WalletState } from '../../services/walletService.ts';
import { logOut, signInWithGoogle } from '../../lib/firebase.ts';
import { truncateHash } from '../../utils/currency.ts';
import { ActivityNotification } from '../../types/index.ts';

interface DashboardLayoutProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onExitToWebsite: () => void;
  walletState: WalletState;
  appMode: 'demo' | 'sepolia';
  onToggleAppMode: (mode: 'demo' | 'sepolia') => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  currentTab,
  onSelectTab,
  onExitToWebsite,
  walletState,
  appMode,
  onToggleAppMode,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState<string | null>(
    weyvoraStorage.getAuthenticatedEmail()
  );

  React.useEffect(() => {
    setAuthEmail(weyvoraStorage.getAuthenticatedEmail());
    return weyvoraStorage.subscribe(() => {
      setAuthEmail(weyvoraStorage.getAuthenticatedEmail());
    });
  }, []);

  const profile = weyvoraStorage.getProfile();
  const notifications = weyvoraStorage.getNotifications();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'payment-links', label: 'Payment Links', icon: LinkIcon },
    { id: 'transactions', label: 'Transactions', icon: CreditCard },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'refunds', label: 'Refunds', icon: RotateCcw },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'developer-settings', label: 'Developer Portal', icon: Terminal },
    { id: 'business-settings', label: 'Business Settings', icon: Settings },
  ];

  const handleTabClick = (tabId: string) => {
    onSelectTab(tabId);
    setMobileMenuOpen(false);
  };

  const handleOpenNotifications = () => {
    setNotificationsOpen(!notificationsOpen);
    if (!notificationsOpen && unreadCount > 0) {
      weyvoraStorage.markNotificationsAsRead();
    }
  };

  const currentNav = navItems.find((n) => n.id === currentTab) || navItems[0];

  return (
    <div className="min-h-screen weyvora-backdrop text-[#F3F8FA] flex overflow-hidden">
      {/* DESKTOP SIDEBAR */}
      <aside
        className={`hidden md:flex flex-col border-r glass-nav transition-all duration-300 relative z-30 shrink-0 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Logo Lockup */}
        <div className="h-18 px-5 flex items-center justify-between border-b border-white/10">
          <button
            onClick={onExitToWebsite}
            className="flex items-center gap-3 overflow-hidden text-left focus:outline-none cursor-pointer"
            aria-label="WEYVORA Home"
          >
            <WeyvoraOrbitMark size={30} />
            {!sidebarCollapsed && (
              <span className="font-extrabold uppercase font-sans text-sm tracking-widest text-[#F3F8FA]">
                WEYVORA
              </span>
            )}
          </button>

          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="text-[#CDE0E8]/75 hover:text-[#F3F8FA] p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Navigation Items List */}
        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleTabClick(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group cursor-pointer border ${
                  isActive
                    ? 'glass-tint-teal text-[#F3F8FA] border-[#1686A8]/55 shadow-sm'
                    : 'border-transparent text-[#CDE0E8]/78 hover:text-[#F3F8FA] hover:bg-white/[0.06]'
                }`}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon
                  size={17}
                  className={`shrink-0 transition-colors ${
                    isActive ? 'text-[#1686A8]' : 'text-[#CDE0E8]/65 group-hover:text-[#F3F8FA]'
                  }`}
                />
                {!sidebarCollapsed && (
                  <span className="truncate tracking-wide">{item.label}</span>
                )}
                {isActive && !sidebarCollapsed && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1686A8] ml-auto shrink-0" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer with Mode & Exit */}
        <div className="p-4 border-t border-white/10 bg-white/[0.02] space-y-3">
          {!sidebarCollapsed ? (
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#CDE0E8]/70 mb-1.5">
                <span>OPERATING MODE</span>
                <span className="text-[#F3F8FA] uppercase font-bold">{appMode}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 glass-inset rounded-lg">
                <button
                  onClick={() => onToggleAppMode('demo')}
                  className={`py-1.5 text-[10px] font-mono rounded-md font-semibold transition-colors cursor-pointer ${
                    appMode === 'demo'
                      ? 'bg-[#8B5A3C]/45 text-[#F4E6DC] border border-[#8B5A3C]/60'
                      : 'text-[#CDE0E8]/65 hover:text-[#F3F8FA]'
                  }`}
                >
                  Demo
                </button>
                <button
                  onClick={() => onToggleAppMode('sepolia')}
                  className={`py-1.5 text-[10px] font-mono rounded-md font-semibold transition-colors cursor-pointer ${
                    appMode === 'sepolia'
                      ? 'bg-[#1686A8]/40 text-white border border-[#1686A8]/60'
                      : 'text-[#CDE0E8]/65 hover:text-[#F3F8FA]'
                  }`}
                >
                  Sepolia
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <span
                className={`w-2 h-2 rounded-full inline-block ${
                  appMode === 'sepolia' ? 'bg-[#1686A8]' : 'bg-[#8B5A3C]'
                }`}
              />
            </div>
          )}

          <button
            onClick={onExitToWebsite}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-mono text-[#CDE0E8]/75 hover:text-[#F3F8FA] rounded-lg hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            {!sidebarCollapsed && <span>Exit to Website</span>}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header */}
        <header className="h-18 px-4 sm:px-8 border-b glass-nav flex items-center justify-between gap-4 shrink-0 z-20">
          {/* Left: Mobile Toggle & Breadcrumb */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-[#E8F1F5] hover:text-white glass-btn-ghost cursor-pointer"
              aria-label="Toggle Navigation"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <div className="text-left">
              <div className="flex items-center gap-1.5 text-xs text-[#CDE0E8]/70 font-mono">
                <span>WEYVORA</span>
                <span>/</span>
                <span className="text-[#1686A8] capitalize">{currentNav.label}</span>
              </div>
              <h1 className="text-base font-bold text-[#F3F8FA] tracking-tight leading-tight hidden sm:block">
                {currentNav.label}
              </h1>
            </div>
          </div>

          {/* Right Header Zone: Network Indicator, Wallet, Notifications, Profile */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Network Indicator */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg glass-inset font-mono text-xs text-[#E8F1F5]">
              <span
                className={`w-2 h-2 rounded-full ${
                  appMode === 'sepolia' ? 'bg-[#1686A8]' : 'bg-[#8B5A3C]'
                }`}
              />
              <span>{appMode === 'sepolia' ? 'Ethereum Sepolia' : 'Demo Simulator'}</span>
            </div>

            {/* Google Merchant Sign-In / Session Button */}
            <button
              onClick={async () => {
                try {
                  if (authEmail) {
                    await logOut();
                  } else {
                    const user = await signInWithGoogle();
                    if (user) {
                      await weyvoraStorage.ensureBackendMerchantSession(appMode);
                    }
                  }
                } catch (err) {
                  console.error('[WEYVORA Auth]', err);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                authEmail ? 'glass-btn-ghost text-[#E8F1F5]' : 'glass-btn-primary text-white'
              }`}
              title={authEmail ? `Signed in as ${authEmail} (click to sign out)` : 'Sign in with Google to sync workspace'}
            >
              <Shield size={13} className={authEmail ? 'text-[#1686A8]' : ''} />
              <span className="max-w-[140px] truncate">
                {authEmail ? authEmail : 'Sign In'}
              </span>
            </button>

            {/* Wallet Connect Button */}
            <button
              onClick={() => {
                if (walletState.isConnected) {
                  onSelectTab('business-settings');
                } else {
                  weyvoraWallet.connect();
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                walletState.isConnected
                  ? 'glass-tint-teal text-[#E6F6FB]'
                  : 'glass-btn-ghost text-[#CDE0E8]'
              }`}
            >
              <Wallet size={13} className={walletState.isConnected ? 'text-[#1686A8]' : ''} />
              <span>
                {walletState.isConnected
                  ? truncateHash(walletState.address || '')
                  : 'Connect Wallet'}
              </span>
            </button>

            {/* Notifications Bell Dropdown */}
            <div className="relative">
              <button
                onClick={handleOpenNotifications}
                className="p-2 rounded-lg glass-btn-ghost text-[#E8F1F5] hover:text-white transition-colors relative cursor-pointer"
                aria-label="Activity Notifications"
              >
                <Bell size={15} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D71927]" />
                )}
              </button>

              {/* Notification Popover */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 glass-modal rounded-2xl p-4 z-50 text-left">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#F3F8FA]">
                      Notifications
                    </span>
                    <span className="text-[10px] font-mono text-[#1686A8]">
                      {notifications.length} Total
                    </span>
                  </div>

                  <div className="divide-y divide-white/10 max-h-64 overflow-y-auto mt-2">
                    {notifications.map((notif) => (
                      <div key={notif.id} className="py-2.5">
                        <p className="text-xs font-semibold text-[#F3F8FA]">{notif.title}</p>
                        <p className="text-[11px] text-[#CDE0E8]/78 mt-0.5 leading-relaxed">
                          {notif.message}
                        </p>
                        <span className="text-[9px] font-mono text-[#CDE0E8]/55 mt-1 block">
                          {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar / Quick Link */}
            <button
              onClick={() => onSelectTab('business-settings')}
              className="flex items-center gap-2 pl-2 border-l border-white/12 hover:opacity-85 transition-opacity cursor-pointer"
              title="Merchant Profile"
            >
              <div className="w-8 h-8 rounded-full glass-tint-teal flex items-center justify-center font-bold font-mono text-xs text-[#F3F8FA]">
                {profile.name.slice(0, 2).toUpperCase()}
              </div>
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden glass-modal border-b border-white/12 p-4 space-y-1 z-30">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-left border ${
                    isActive
                      ? 'glass-tint-teal text-[#F3F8FA] border-[#1686A8]/55'
                      : 'border-transparent text-[#CDE0E8]/80 hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon size={16} className={isActive ? 'text-[#1686A8]' : ''} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Main Viewport Content with Scroll */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
