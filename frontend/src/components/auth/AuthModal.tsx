/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ShieldCheck } from 'lucide-react';
import { weyvoraStorage, SUPPORTED_TOKENS } from '../../services/storage.ts';
import { weyvoraWallet } from '../../services/walletService.ts';
import {
  getCurrentAuthUser,
  logOut,
  signInWithGoogle,
  subscribeToAuthState,
} from '../../lib/firebase.ts';
import { SupportedTokenSymbol } from '../../types/index.ts';
import { WeyvoraOrbitMark } from '../brand/WeyvoraLogo.tsx';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'signin' | 'register' | 'onboarding'>('signin');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Onboarding Wizard State (Steps 1 to 5)
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [bizName, setBizName] = useState('Aetherion Cloud Systems');
  const [bizCategory, setBizCategory] = useState('Infrastructure & SaaS');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'CAD'>('USD');
  const [token, setToken] = useState<SupportedTokenSymbol>('USDC');
  const [isWalletConnected, setIsWalletConnected] = useState(false);

  useEffect(() => {
    void getCurrentAuthUser().then((user) => {
      setCurrentUser(user);
      if (user?.email) {
        setEmail((prev) => prev || user.email || '');
      }
    });
    return subscribeToAuthState((user) => {
      setCurrentUser(user);
      if (user?.email) {
        setEmail((prev) => prev || user.email || '');
      }
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      const profile = weyvoraStorage.getProfile();
      if (profile.name) setBizName(profile.name);
      if (profile.category) setBizCategory(profile.category);
      if (profile.displayCurrency) setCurrency(profile.displayCurrency);
      if (profile.preferredToken) setToken(profile.preferredToken);
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const completeAuthenticatedEntry = async () => {
    await weyvoraStorage.ensureBackendMerchantSession();
    await Promise.all([
      weyvoraStorage.syncFromServer('sepolia'),
      weyvoraStorage.syncFromServer('demo'),
    ]);
    onSuccess();
    onClose();
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const user = await signInWithGoogle();
      if (!user) {
        return;
      }
      setCurrentUser(user);
      if (user.email) setEmail(user.email);
      await completeAuthenticatedEntry();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Google authentication was cancelled or failed.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleContinueExistingSession = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await completeAuthenticatedEntry();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to verify existing merchant session.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await logOut();
      const user = await signInWithGoogle();
      if (!user) return;
      setCurrentUser(user);
      if (user.email) setEmail(user.email);
      await completeAuthenticatedEntry();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Google account switch was cancelled or failed.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStartRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleLoading(true);
    try {
      let activeUser = await getCurrentAuthUser();
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) {
        return;
      }
      setCurrentUser(activeUser);
      if (!email.trim() && activeUser.email) {
        setEmail(activeUser.email);
      }
      await weyvoraStorage.ensureBackendMerchantSession();
      setMode('onboarding');
      setOnboardingStep(1);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Please complete Google authentication to register your merchant account.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleConnectWalletInWizard = async () => {
    const res = await weyvoraWallet.connect();
    if (res.isConnected) {
      setIsWalletConnected(true);
    }
  };

  const handleFinishOnboarding = async () => {
    setError(null);
    setSavingOnboarding(true);
    try {
      let activeUser = await getCurrentAuthUser();
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) {
        setError('Google authentication is required to complete merchant registration.');
        return;
      }

      await weyvoraStorage.registerMerchantProfileAsync({
        name: bizName.trim() || 'Aetherion Cloud Systems',
        email: email.trim() || activeUser.email || 'finance@merchant.io',
        category: bizCategory,
        displayCurrency: currency,
        preferredToken: token,
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to save merchant registration details.'
      );
    } finally {
      setSavingOnboarding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#050E13]/72 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-md glass-modal rounded-2xl overflow-hidden z-10 text-left">
        <div
          className="h-[2px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(22,134,168,0.9) 0%, rgba(139,90,60,0.75) 55%, rgba(215,25,39,0.8) 100%)',
          }}
        />
        <div className="p-6 sm:p-8">
          {/* Header with Orbit Icon */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <WeyvoraOrbitMark size={30} />
              <div>
                <h3 className="text-base font-bold text-[#F3F8FA]">
                  {mode === 'onboarding'
                    ? `Merchant Onboarding (${onboardingStep}/5)`
                    : mode === 'signin'
                    ? 'Merchant Sign In'
                    : 'Register Merchant Account'}
                </h3>
                <p className="text-[11px] text-[#1686A8] font-mono">
                  {mode === 'onboarding' ? 'CONFIGURE SETTLEMENT' : 'MERCHANT WORKSPACE ACCESS'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-[#CDE0E8]/75 hover:text-[#F3F8FA] text-xs font-mono px-2 py-1 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-lg glass-tint-crimson text-xs text-[#FFDCE0]">
              {error}
            </div>
          )}

          {/* SIGN IN VIEW */}
          {mode === 'signin' && (
            <div className="mt-6 space-y-4 text-xs">
              {currentUser ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl glass-inset space-y-1">
                    <div className="flex items-center gap-2 text-[#F3F8FA] font-semibold">
                      <ShieldCheck size={15} className="text-[#1686A8]" />
                      <span>Authenticated Google Account</span>
                    </div>
                    <p className="text-xs font-mono text-[#CDE0E8]/80 break-all">
                      {currentUser.email || currentUser.uid}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleContinueExistingSession}
                    disabled={googleLoading}
                    className="w-full py-2.5 rounded-lg glass-btn-primary disabled:opacity-60 font-bold uppercase tracking-wider text-xs cursor-pointer"
                  >
                    {googleLoading ? 'Loading Workspace...' : 'Open Merchant Workspace'}
                  </button>

                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    disabled={googleLoading}
                    className="w-full py-2.5 rounded-lg glass-btn-ghost font-mono text-xs cursor-pointer"
                  >
                    Switch Google Account
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-[#E8F1F5]/80 leading-relaxed">
                    Sign in with your Google account to access your registered merchant workspace,
                    invoices, and Sepolia settlement ledger.
                  </p>

                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={googleLoading}
                    className="w-full py-2.5 rounded-lg glass-btn-primary disabled:opacity-60 font-bold uppercase tracking-wider text-xs cursor-pointer"
                  >
                    {googleLoading ? 'Authenticating...' : 'Continue with Google'}
                  </button>
                </div>
              )}

              <p className="text-center text-[11px] text-[#CDE0E8]/70 pt-2">
                Need to set up your merchant profile?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className="text-[#F3F8FA] underline decoration-[#1686A8] underline-offset-2 font-semibold cursor-pointer"
                >
                  Register Merchant
                </button>
              </p>
            </div>
          )}

          {/* REGISTRATION VIEW */}
          {mode === 'register' && (
            <form onSubmit={handleStartRegister} className="mt-6 space-y-4 text-xs">
              {currentUser ? (
                <div className="p-3 rounded-xl glass-inset space-y-1">
                  <div className="flex items-center gap-2 text-[#F3F8FA] font-semibold">
                    <ShieldCheck size={14} className="text-[#1686A8]" />
                    <span>Google Account Connected</span>
                  </div>
                  <p className="text-[11px] font-mono text-[#CDE0E8]/80 break-all">
                    {currentUser.email || currentUser.uid}
                  </p>
                </div>
              ) : (
                <p className="text-[#E8F1F5]/80 leading-relaxed">
                  Connect your Google account to bind your merchant registration and save your
                  settlement settings to the shared ledger.
                </p>
              )}

              <div>
                <label className="block text-[#E8F1F5] font-semibold mb-1.5">
                  Merchant Billing Email
                </label>
                <input
                  type="email"
                  placeholder="contact@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full glass-input rounded-lg px-3 py-2.5"
                />
              </div>

              <button
                type="submit"
                disabled={googleLoading}
                className="w-full py-2.5 rounded-lg glass-btn-primary disabled:opacity-60 font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
              >
                {googleLoading
                  ? 'Connecting Google Account...'
                  : currentUser
                  ? 'Continue to Onboarding Setup'
                  : 'Continue with Google to Register'}
              </button>

              <p className="text-center text-[11px] text-[#CDE0E8]/70 pt-2">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('signin');
                  }}
                  className="text-[#F3F8FA] underline decoration-[#1686A8] underline-offset-2 font-semibold cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            </form>
          )}

          {/* 5-STEP ONBOARDING WIZARD */}
          {mode === 'onboarding' && (
            <div className="mt-6 space-y-5 text-xs">
              {/* Step Progress Bar */}
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className={`h-1 rounded-full transition-colors ${
                      step <= onboardingStep
                        ? step === 5
                          ? 'bg-[#D71927]'
                          : step >= 3
                          ? 'bg-[#8B5A3C]'
                          : 'bg-[#1686A8]'
                        : 'bg-white/12'
                    }`}
                  />
                ))}
              </div>

              {/* Step 1: Business Name */}
              {onboardingStep === 1 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#F3F8FA]">1. Enter Business Name</h4>
                  <p className="text-[#CDE0E8]/80">
                    What name should appear on customer invoices and checkout pages?
                  </p>
                  <input
                    type="text"
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    className="w-full glass-input rounded-lg px-3 py-2.5"
                  />
                  <button
                    onClick={() => setOnboardingStep(2)}
                    className="w-full py-2.5 rounded-lg glass-btn-primary font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
                  >
                    Next Step
                  </button>
                </div>
              )}

              {/* Step 2: Category */}
              {onboardingStep === 2 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#F3F8FA]">2. Select Business Category</h4>
                  <p className="text-[#CDE0E8]/80">
                    Tailors default invoice line items and transaction reports.
                  </p>
                  <select
                    value={bizCategory}
                    onChange={(e) => setBizCategory(e.target.value)}
                    className="w-full glass-input rounded-lg px-3 py-2.5"
                  >
                    <option value="Infrastructure & SaaS">Infrastructure & Cloud SaaS</option>
                    <option value="E-Commerce & Digital Goods">E-Commerce & Retail</option>
                    <option value="Consulting & Independent Agency">
                      Independent Contractor / Agency
                    </option>
                    <option value="Developer Platform">Web3 Protocol / Foundation</option>
                  </select>
                  <button
                    onClick={() => setOnboardingStep(3)}
                    className="w-full py-2.5 rounded-lg glass-btn-primary font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
                  >
                    Next Step
                  </button>
                </div>
              )}

              {/* Step 3: Currency */}
              {onboardingStep === 3 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#F3F8FA]">
                    3. Configure Display Currency
                  </h4>
                  <p className="text-[#CDE0E8]/80">
                    Base reference currency for invoicing summaries.
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {(['USD', 'EUR', 'GBP', 'CAD'] as const).map((curr) => (
                      <button
                        key={curr}
                        onClick={() => setCurrency(curr)}
                        className={`py-2 rounded-lg font-mono font-bold text-center border transition-colors cursor-pointer ${
                          currency === curr
                            ? 'glass-tint-teal text-[#F3F8FA]'
                            : 'glass-inset text-[#CDE0E8]/75 hover:border-white/25'
                        }`}
                      >
                        {curr}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setOnboardingStep(4)}
                    className="w-full py-2.5 rounded-lg glass-btn-primary font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
                  >
                    Next Step
                  </button>
                </div>
              )}

              {/* Step 4: Token Selection */}
              {onboardingStep === 4 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#F3F8FA]">
                    4. Preferred Stablecoin Token
                  </h4>
                  <p className="text-[#CDE0E8]/80">
                    Default token preset for generated payment links.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {SUPPORTED_TOKENS.map((t) => (
                      <button
                        key={t.symbol}
                        onClick={() => setToken(t.symbol)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          token === t.symbol
                            ? 'glass-tint-teal text-[#F3F8FA]'
                            : 'glass-inset text-[#CDE0E8]/75 hover:border-white/25'
                        }`}
                      >
                        <p className="font-bold font-mono">{t.symbol}</p>
                        <p className="text-[10px] text-[#CDE0E8]/70">{t.name}</p>
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setOnboardingStep(5)}
                    className="w-full py-2.5 rounded-lg glass-btn-primary font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
                  >
                    Next Step
                  </button>
                </div>
              )}

              {/* Step 5: Wallet Connect or Skip */}
              {onboardingStep === 5 && (
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-[#F3F8FA]">
                    5. Connect Wallet (Optional)
                  </h4>
                  <p className="text-[#CDE0E8]/80">
                    Connect your Ethereum Sepolia wallet to receive direct payouts or skip for demo
                    mode.
                  </p>

                  <div className="p-3 rounded-xl glass-inset flex items-center justify-between">
                    <span className="font-mono text-[#E8F1F5]">
                      {isWalletConnected ? 'Wallet Connected' : 'No Wallet Connected'}
                    </span>
                    {!isWalletConnected && (
                      <button
                        type="button"
                        onClick={handleConnectWalletInWizard}
                        className="px-3 py-1.5 rounded-md glass-btn-ghost text-xs font-mono cursor-pointer"
                      >
                        Connect
                      </button>
                    )}
                  </div>

                  <button
                    onClick={handleFinishOnboarding}
                    disabled={savingOnboarding}
                    className="w-full py-2.5 rounded-lg glass-btn-primary disabled:opacity-60 font-bold uppercase tracking-wider text-xs mt-2 cursor-pointer"
                  >
                    {savingOnboarding
                      ? 'Saving Merchant Account...'
                      : 'Complete Onboarding & Open Workspace'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
