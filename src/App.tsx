/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { WebsiteNav } from './components/website/WebsiteNav.tsx';
import { HeroSection } from './components/website/HeroSection.tsx';
import { CapabilitiesSection } from './components/website/CapabilitiesSection.tsx';
import { HowItWorksSection } from './components/website/HowItWorksSection.tsx';
import { DeveloperSection } from './components/website/DeveloperSection.tsx';
import { WebsiteFooter } from './components/website/WebsiteFooter.tsx';
import { DashboardLayout } from './components/dashboard/DashboardLayout.tsx';
import { OverviewView } from './components/dashboard/OverviewView.tsx';
import { InvoicesView } from './components/dashboard/InvoicesView.tsx';
import { PaymentLinksView } from './components/dashboard/PaymentLinksView.tsx';
import { TransactionsView } from './components/dashboard/TransactionsView.tsx';
import { CustomersView } from './components/dashboard/CustomersView.tsx';
import { RefundsView } from './components/dashboard/RefundsView.tsx';
import { AnalyticsView } from './components/dashboard/AnalyticsView.tsx';
import { DeveloperSettingsView } from './components/dashboard/DeveloperSettingsView.tsx';
import { BusinessSettingsView } from './components/dashboard/BusinessSettingsView.tsx';
import { CustomerCheckoutPage } from './components/checkout/CustomerCheckoutPage.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';
import { ToastContainer, ToastMessage } from './components/common/NotificationToast.tsx';
import { weyvoraStorage } from './services/storage.ts';
import { weyvoraWallet, WalletState } from './services/walletService.ts';
import {
  buildInvoicePaymentPath,
  buildPaymentLinkPath,
  parseRouteFromLocation,
} from './utils/routing.ts';

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseRouteFromLocation(
          window.location.pathname,
          window.location.search,
          window.location.hash
        )
      : { view: 'website' as const };

  // Navigation View State: 'website' | 'dashboard' | 'checkout'
  const [currentView, setCurrentView] = useState<'website' | 'dashboard' | 'checkout'>(
    initialRoute.view
  );
  const [dashboardTab, setDashboardTab] = useState<string>('overview');
  const [checkoutInvoiceId, setCheckoutInvoiceId] = useState<string | undefined>(
    initialRoute.invoiceId
  );
  const [checkoutLinkId, setCheckoutLinkId] = useState<string | undefined>(
    initialRoute.paymentLinkId
  );
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCreateInvoiceModalOpen, setIsCreateInvoiceModalOpen] = useState(false);
  const [targetRefundPaymentId, setTargetRefundPaymentId] = useState<string | null>(null);

  // App mode: 'demo' | 'sepolia'
  const [appMode, setAppMode] = useState<'demo' | 'sepolia'>(weyvoraStorage.getAppMode());
  const [walletState, setWalletState] = useState<WalletState>(weyvoraWallet.getState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Subscribe to storage, wallet, and browser history popstate updates
  useEffect(() => {
    const unsubStorage = weyvoraStorage.subscribe(() => {
      setAppMode(weyvoraStorage.getAppMode());
    });
    const unsubWallet = weyvoraWallet.subscribe(setWalletState);

    const handlePopState = () => {
      const parsed = parseRouteFromLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      setCheckoutInvoiceId(parsed.invoiceId);
      setCheckoutLinkId(parsed.paymentLinkId);
      setCurrentView(parsed.view);
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      unsubStorage();
      unsubWallet();
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const addToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleToggleAppMode = (mode: 'demo' | 'sepolia') => {
    weyvoraStorage.setAppMode(mode);
    setAppMode(mode);
    addToast(
      'info',
      mode === 'sepolia' ? 'Ethereum Sepolia Active' : 'Simulation Mode Active',
      mode === 'sepolia'
        ? 'Transactions now require MetaMask authorization and will be broadcast on Sepolia.'
        : 'Transactions use deterministic simulation without requiring wallet signatures.'
    );
  };

  const navigateToAppView = (view: 'website' | 'dashboard') => {
    setCheckoutInvoiceId(undefined);
    setCheckoutLinkId(undefined);
    setCurrentView(view);
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/' || window.location.search || window.location.hash)
    ) {
      window.history.pushState({ view }, '', '/');
    }
  };

  const handleOpenCheckout = (invoiceId: string) => {
    setCheckoutInvoiceId(invoiceId);
    setCheckoutLinkId(undefined);
    setCurrentView('checkout');
    if (typeof window !== 'undefined') {
      const nextPath = buildInvoicePaymentPath(invoiceId);
      if (window.location.pathname !== nextPath || window.location.search) {
        window.history.pushState({ view: 'checkout', invoiceId }, '', nextPath);
      }
    }
  };

  const handleOpenPaymentLinkCheckout = (linkId: string) => {
    setCheckoutLinkId(linkId);
    setCheckoutInvoiceId(undefined);
    setCurrentView('checkout');
    if (typeof window !== 'undefined') {
      const nextPath = buildPaymentLinkPath(linkId);
      if (window.location.pathname !== nextPath || window.location.search) {
        window.history.pushState({ view: 'checkout', paymentLinkId: linkId }, '', nextPath);
      }
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleInitiateRefundFromTx = (paymentId: string) => {
    setTargetRefundPaymentId(paymentId);
    setDashboardTab('refunds');
  };

  return (
    <div className="min-h-screen bg-[#06110C] text-neutral-100 flex flex-col font-sans selection:bg-[#A31C18] selection:text-white">
      {/* 1. PUBLIC WEBSITE VIEW */}
      {currentView === 'website' && (
        <div className="flex-1 flex flex-col">
          <WebsiteNav
            onOpenDashboard={() => navigateToAppView('dashboard')}
            onOpenAuth={() => setIsAuthOpen(true)}
            onNavigateSection={handleNavigateSection}
          />

          <main className="flex-1">
            <HeroSection
              onLaunchDashboard={() => navigateToAppView('dashboard')}
              onExplore={() => handleNavigateSection('capabilities')}
              onOpenCheckoutDemo={handleOpenCheckout}
            />

            <CapabilitiesSection
              onOpenDashboardTab={(tab) => {
                setDashboardTab(tab);
                navigateToAppView('dashboard');
              }}
            />

            <HowItWorksSection />

            <DeveloperSection />
          </main>

          <WebsiteFooter
            onOpenDashboard={() => navigateToAppView('dashboard')}
            onNavigateSection={handleNavigateSection}
          />
        </div>
      )}

      {/* 2. MERCHANT DASHBOARD WORKSPACE VIEW */}
      {currentView === 'dashboard' && (
        <DashboardLayout
          currentTab={dashboardTab}
          onSelectTab={setDashboardTab}
          onExitToWebsite={() => navigateToAppView('website')}
          walletState={walletState}
          appMode={appMode}
          onToggleAppMode={handleToggleAppMode}
        >
          {dashboardTab === 'overview' && (
            <OverviewView
              appMode={appMode}
              onNavigate={setDashboardTab}
              onOpenCreateInvoice={() => {
                setDashboardTab('invoices');
                setIsCreateInvoiceModalOpen(true);
              }}
              onOpenCheckout={handleOpenCheckout}
            />
          )}

          {dashboardTab === 'invoices' && (
            <InvoicesView
              appMode={appMode}
              onOpenCheckout={handleOpenCheckout}
              isCreateModalOpen={isCreateInvoiceModalOpen}
              onCloseCreateModal={() => setIsCreateInvoiceModalOpen(false)}
            />
          )}

          {dashboardTab === 'payment-links' && (
            <PaymentLinksView appMode={appMode} onOpenCheckout={handleOpenPaymentLinkCheckout} />
          )}

          {dashboardTab === 'transactions' && (
            <TransactionsView appMode={appMode} onInitiateRefund={handleInitiateRefundFromTx} />
          )}

          {dashboardTab === 'customers' && <CustomersView appMode={appMode} />}

          {dashboardTab === 'refunds' && (
            <RefundsView appMode={appMode} initialPaymentId={targetRefundPaymentId} />
          )}

          {dashboardTab === 'analytics' && <AnalyticsView appMode={appMode} />}

          {dashboardTab === 'developer-settings' && <DeveloperSettingsView />}

          {dashboardTab === 'business-settings' && (
            <BusinessSettingsView
              appMode={appMode}
              onSignOut={() => navigateToAppView('website')}
              walletState={walletState}
            />
          )}
        </DashboardLayout>
      )}

      {/* 3. CUSTOMER CHECKOUT VIEW */}
      {currentView === 'checkout' && (
        <CustomerCheckoutPage
          invoiceId={checkoutInvoiceId}
          paymentLinkId={checkoutLinkId}
          onBackToApp={() => navigateToAppView('dashboard')}
        />
      )}

      {/* Auth / Onboarding Wizard Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={() => {
          setIsAuthOpen(false);
          navigateToAppView('dashboard');
          addToast('success', 'Merchant Workspace Ready', 'Logged in to merchant administration.');
        }}
      />

      {/* Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
    </div>
  );
}
