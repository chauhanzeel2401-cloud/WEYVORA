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
        className="fixed inset-0 bg-[#06110C]/85 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div
        className="relative w-full max-w-md bg-[#171717] border border-[#171717] rounded-xl shadow-2xl p-6 sm:p-8 z-10 text-left"
        style={{
          boxShadow: '0 25px 50px -12px rgba(6, 17, 12, 0.95), 0 0 0 1px rgba(163, 28, 24, 0.25)',
        }}
      >
        {/* Header with Orbit Icon */}
        <div className="flex items-center justify-between pb-4 border-b border-[#06110C]">
          <div className="flex items-center gap-3">
            <WeyvoraOrbitMark size={28} />
            <div>
              <h3 className="text-base font-bold text-neutral-100">
                {mode === 'onboarding'
                  ? `Merchant Onboarding (${onboardingStep}/5)`
                  : mode === 'signin'
                  ? 'Merchant Sign In'
                  : 'Register Merchant Account'}
              </h3>
              <p className="text-[11px] text-neutral-400 font-mono">
                {mode === 'onboarding' ? 'CONFIGURE SETTLEMENT' : 'MERCHANT WORKSPACE ACCESS'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-100 text-xs font-mono"
          >
            Cancel
          </button>
        </div>

        {error && (
          <div className="mt-4 p-2.5 rounded bg-[#06110C] border border-[#A31C18]/50 text-xs text-[#A31C18]">
            {error}
          </div>
        )}

        {/* SIGN IN VIEW */}
        {mode === 'signin' && (
          <div className="mt-6 space-y-4 text-xs">
            {currentUser ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded bg-[#06110C] border border-[#171717] space-y-1">
                  <div className="flex items-center gap-2 text-neutral-200 font-semibold">
                    <ShieldCheck size={15} className="text-[#A31C18]" />
                    <span>Authenticated Google Account</span>
                  </div>
                  <p className="text-xs font-mono text-neutral-400 break-all">
                    {currentUser.email || currentUser.uid}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleContinueExistingSession}
                  disabled={googleLoading}
                  className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-60 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md transition-colors cursor-pointer"
                >
                  {googleLoading ? 'Loading Workspace...' : 'Open Merchant Workspace'}
                </button>

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  disabled={googleLoading}
                  className="w-full py-2.5 rounded bg-[#06110C] border border-[#171717] hover:border-[#A31C18]/60 text-neutral-300 font-mono text-xs cursor-pointer"
                >
                  Switch Google Account
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-neutral-400 leading-relaxed">
                  Sign in with your Google account to access your registered merchant workspace,
                  invoices, and Sepolia settlement ledger.
                </p>

                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  disabled={googleLoading}
                  className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-60 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md transition-colors cursor-pointer"
                >
                  {googleLoading ? 'Authenticating...' : 'Continue with Google'}
                </button>
              </div>
            )}

            <p className="text-center text-[11px] text-neutral-400 pt-2">
              Need to set up your merchant profile?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
                className="text-neutral-200 underline font-semibold"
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
              <div className="p-3 rounded bg-[#06110C] border border-[#171717] space-y-1">
                <div className="flex items-center gap-2 text-neutral-200 font-semibold">
                  <ShieldCheck size={14} className="text-[#A31C18]" />
                  <span>Google Account Connected</span>
                </div>
                <p className="text-[11px] font-mono text-neutral-400 break-all">
                  {currentUser.email || currentUser.uid}
                </p>
              </div>
            ) : (
              <p className="text-neutral-400 leading-relaxed">
                Connect your Google account to bind your merchant registration and save your
                settlement settings to the shared ledger.
              </p>
            )}

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">
                Merchant Billing Email
              </label>
              <input
                type="email"
                placeholder="contact@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <button
              type="submit"
              disabled={googleLoading}
              className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-60 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md mt-2 cursor-pointer"
            >
              {googleLoading
                ? 'Connecting Google Account...'
                : currentUser
                ? 'Continue to Onboarding Setup'
                : 'Continue with Google to Register'}
            </button>

            <p className="text-center text-[11px] text-neutral-400 pt-2">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('signin');
                }}
                className="text-neutral-200 underline font-semibold"
              >
                Sign In
              </button>
            </p>
          </form>
        )}

        {/* 5-STEP ONBOARDING WIZARD */}
        {mode === 'onboarding' && (
          <div className="mt-6 space-y-5 text-xs">
            {/* Step 1: Business Name */}
            {onboardingStep === 1 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-neutral-100">1. Enter Business Name</h4>
                <p className="text-neutral-400">
                  What name should appear on customer invoices and checkout pages?
                </p>
                <input
                  type="text"
                  required
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
                <button
                  onClick={() => setOnboardingStep(2)}
                  className="w-full py-2.5 rounded bg-[#A31C18] text-neutral-100 font-bold uppercase tracking-wider text-xs mt-2"
                >
                  Next Step
                </button>
              </div>
            )}

            {/* Step 2: Category */}
            {onboardingStep === 2 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-neutral-100">2. Select Business Category</h4>
                <p className="text-neutral-400">
                  Tailors default invoice line items and transaction reports.
                </p>
                <select
                  value={bizCategory}
                  onChange={(e) => setBizCategory(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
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
                  className="w-full py-2.5 rounded bg-[#A31C18] text-neutral-100 font-bold uppercase tracking-wider text-xs mt-2"
                >
                  Next Step
                </button>
              </div>
            )}

            {/* Step 3: Currency */}
            {onboardingStep === 3 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-neutral-100">
                  3. Configure Display Currency
                </h4>
                <p className="text-neutral-400">
                  Base reference currency for invoicing summaries.
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {(['USD', 'EUR', 'GBP', 'CAD'] as const).map((curr) => (
                    <button
                      key={curr}
                      onClick={() => setCurrency(curr)}
                      className={`py-2 rounded font-mono font-bold text-center border ${
                        currency === curr
                          ? 'bg-[#06110C] border-[#A31C18] text-neutral-100'
                          : 'bg-[#171717] border-[#171717] text-neutral-400'
                      }`}
                    >
                      {curr}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setOnboardingStep(4)}
                  className="w-full py-2.5 rounded bg-[#A31C18] text-neutral-100 font-bold uppercase tracking-wider text-xs mt-2"
                >
                  Next Step
                </button>
              </div>
            )}

            {/* Step 4: Token Selection */}
            {onboardingStep === 4 && (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-neutral-100">
                  4. Preferred Stablecoin Token
                </h4>
                <p className="text-neutral-400">
                  Default token preset for generated payment links.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SUPPORTED_TOKENS.map((t) => (
                    <button
                      key={t.symbol}
                      onClick={() => setToken(t.symbol)}
                      className={`p-2.5 rounded border text-left ${
                        token === t.symbol
                          ? 'bg-[#06110C] border-[#A31C18] text-neutral-100'
                          : 'bg-[#171717] border-[#171717] text-neutral-400'
                      }`}
                    >
                      <p className="font-bold font-mono">{t.symbol}</p>
                      <p className="text-[10px] text-neutral-400">{t.name}</p>
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setOnboardingStep(5)}
                  className="w-full py-2.5 rounded bg-[#A31C18] text-neutral-100 font-bold uppercase tracking-wider text-xs mt-2"
                >
                  Next Step
                </button>
              </div>
            )}

            {/* Step 5: Wallet Connect or Skip */}
            {onboardingStep === 5 && (
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-neutral-100">
                  5. Connect Wallet (Optional)
                </h4>
                <p className="text-neutral-400">
                  Connect your Ethereum Sepolia wallet to receive direct payouts or skip for demo
                  mode.
                </p>

                <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between">
                  <span className="font-mono text-neutral-300">
                    {isWalletConnected ? 'Wallet Connected' : 'No Wallet Connected'}
                  </span>
                  {!isWalletConnected && (
                    <button
                      type="button"
                      onClick={handleConnectWalletInWizard}
                      className="px-3 py-1 rounded bg-[#171717] border border-[#171717] text-neutral-200 text-xs font-mono"
                    >
                      Connect
                    </button>
                  )}
                </div>

                <button
                  onClick={handleFinishOnboarding}
                  disabled={savingOnboarding}
                  className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-60 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md mt-2 cursor-pointer"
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
  );
};
