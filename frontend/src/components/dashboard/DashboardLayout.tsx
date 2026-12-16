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
    <div className="min-h-screen bg-[#06110C] text-neutral-100 flex overflow-hidden">
      {/* DESKTOP SIDEBAR */}
      <aside
        className={`hidden md:flex flex-col border-r border-[#171717] bg-[#171717] transition-all duration-300 relative z-30 shrink-0 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Logo Lockup */}
        <div className="h-18 px-5 flex items-center justify-between border-b border-[#06110C]">
          <button
            onClick={onExitToWebsite}
            className="flex items-center gap-3 overflow-hidden text-left focus:outline-none"
            aria-label="WEYVORA Home"
          >
            <WeyvoraOrbitMark size={30} />
            {!sidebarCollapsed && (
              <span className="font-extrabold uppercase font-sans text-sm tracking-widest text-neutral-100">
                WEYVORA
              </span>
            )}
          </button>

          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="text-neutral-400 hover:text-neutral-100 p-1.5 rounded hover:bg-[#06110C] transition-colors"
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
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group cursor-pointer ${
                  isActive
                    ? 'bg-[#06110C] text-neutral-100 border border-[#A31C18]/60 shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-[#06110C]/60'
                }`}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon
                  size={17}
                  className={`shrink-0 transition-colors ${
                    isActive ? 'text-[#A31C18]' : 'text-neutral-400 group-hover:text-neutral-200'
                  }`}
                />
                {!sidebarCollapsed && (
                  <span className="truncate tracking-wide">{item.label}</span>
                )}
                {/* Active indicator mark inspired by orbit symbol */}
                {isActive && !sidebarCollapsed && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A31C18] ml-auto shrink-0" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer with Mode & Exit */}
        <div className="p-4 border-t border-[#06110C] bg-[#171717] space-y-3">
          {!sidebarCollapsed ? (
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 mb-1.5">
                <span>OPERATING MODE</span>
                <span className="text-neutral-200 uppercase font-bold">{appMode}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#06110C] rounded border border-[#171717]">
                <button
                  onClick={() => onToggleAppMode('demo')}
                  className={`py-1 text-[10px] font-mono rounded font-semibold transition-colors ${
                    appMode === 'demo' ? 'bg-[#171717] text-neutral-100' : 'text-neutral-400'
                  }`}
                >
                  Demo
                </button>
                <button
                  onClick={() => onToggleAppMode('sepolia')}
                  className={`py-1 text-[10px] font-mono rounded font-semibold transition-colors ${
                    appMode === 'sepolia' ? 'bg-[#171717] text-[#A31C18]' : 'text-neutral-400'
                  }`}
                >
                  Sepolia
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <span className={`w-2 h-2 rounded-full inline-block ${appMode === 'sepolia' ? 'bg-[#A31C18]' : 'bg-neutral-400'}`} />
            </div>
          )}

          <button
            onClick={onExitToWebsite}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-mono text-neutral-400 hover:text-neutral-100 rounded hover:bg-[#06110C] transition-colors"
          >
            <LogOut size={13} />
            {!sidebarCollapsed && <span>Exit to Website</span>}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header */}
        <header className="h-18 px-4 sm:px-8 border-b border-[#171717] bg-[#171717] flex items-center justify-between gap-4 shrink-0 z-20">
          {/* Left: Mobile Toggle & Breadcrumb */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded text-neutral-400 hover:text-neutral-100 bg-[#06110C]"
              aria-label="Toggle Navigation"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <div className="text-left">
              <div className="flex items-center gap-1.5 text-xs text-neutral-400 font-mono">
                <span>WEYVORA</span>
                <span>/</span>
                <span className="text-neutral-200 capitalize">{currentNav.label}</span>
              </div>
              <h1 className="text-base font-bold text-neutral-100 tracking-tight leading-tight hidden sm:block">
                {currentNav.label}
              </h1>
            </div>
          </div>

          {/* Right Header Zone: Network Indicator, Wallet, Notifications, Profile */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Network Indicator */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#06110C] border border-[#171717] font-mono text-xs text-neutral-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  appMode === 'sepolia' ? 'bg-[#A31C18]' : 'bg-neutral-300'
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
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-colors border ${
                authEmail
                  ? 'bg-[#06110C] border-[#171717] text-neutral-300 hover:border-neutral-700'
                  : 'bg-[#A31C18] border-[#A31C18] text-neutral-100 hover:bg-[#A31C18]/90'
              }`}
              title={authEmail ? `Signed in as ${authEmail} (click to sign out)` : 'Sign in with Google to sync workspace'}
            >
              <Shield size={13} />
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
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-colors border ${
                walletState.isConnected
                  ? 'bg-[#06110C] border-[#171717] text-neutral-200 hover:border-neutral-700'
                  : 'bg-[#171717] border-[#171717] text-neutral-400 hover:text-neutral-100'
              }`}
            >
              <Wallet size={13} className={walletState.isConnected ? 'text-[#A31C18]' : ''} />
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
                className="p-2 rounded-lg bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 transition-colors relative"
                aria-label="Activity Notifications"
              >
                <Bell size={15} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#A31C18]" />
                )}
              </button>

              {/* Notification Popover */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#171717] border border-[#171717] rounded-xl shadow-2xl p-4 z-50 text-left">
                  <div className="flex items-center justify-between pb-3 border-b border-[#06110C]">
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-100">
                      Notifications
                    </span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      {notifications.length} Total
                    </span>
                  </div>

                  <div className="divide-y divide-[#06110C] max-h-64 overflow-y-auto mt-2">
                    {notifications.map((notif) => (
                      <div key={notif.id} className="py-2.5">
                        <p className="text-xs font-semibold text-neutral-200">{notif.title}</p>
                        <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                          {notif.message}
                        </p>
                        <span className="text-[9px] font-mono text-neutral-500 mt-1 block">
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
              className="flex items-center gap-2 pl-2 border-l border-[#06110C] hover:opacity-80 transition-opacity"
              title="Merchant Profile"
            >
              <div className="w-8 h-8 rounded-full bg-[#06110C] border border-[#171717] flex items-center justify-center font-bold font-mono text-xs text-neutral-200">
                {profile.name.slice(0, 2).toUpperCase()}
              </div>
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#171717] border-b border-[#06110C] p-4 space-y-1 z-30">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium text-left ${
                    isActive ? 'bg-[#06110C] text-neutral-100 border border-[#A31C18]/60' : 'text-neutral-400'
                  }`}
                >
                  <Icon size={16} className={isActive ? 'text-[#A31C18]' : ''} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Main Viewport Content with Scroll */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#06110C]">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
