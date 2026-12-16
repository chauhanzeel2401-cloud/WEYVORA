/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  ShieldCheck,
  Building,
  Coins,
  Wallet,
  ArrowRight,
  Check,
  Sparkles,
} from 'lucide-react';
import { weyvoraStorage, SUPPORTED_TOKENS } from '../../services/storage.ts';
import { weyvoraWallet } from '../../services/walletService.ts';
import { signInWithGoogle } from '../../lib/firebase.ts';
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
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Onboarding Wizard State (Steps 1 to 5)
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [bizName, setBizName] = useState('Aetherion Cloud Systems');
  const [bizCategory, setBizCategory] = useState('Infrastructure & SaaS');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'CAD'>('USD');
  const [token, setToken] = useState<SupportedTokenSymbol>('USDC');
  const [isWalletConnected, setIsWalletConnected] = useState(false);

  if (!isOpen) return null;

  const handleGoogleAuth = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Google authentication was cancelled or failed.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in both email and password.');
      return;
    }
    onSuccess();
    onClose();
  };

  const handleStartRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in your email and password.');
      return;
    }
    setMode('onboarding');
    setOnboardingStep(1);
    setError(null);
  };

  const handleConnectWalletInWizard = async () => {
    const res = await weyvoraWallet.connect();
    if (res.isConnected) {
      setIsWalletConnected(true);
    }
  };

  const handleFinishOnboarding = () => {
    weyvoraStorage.updateProfile({
      name: bizName,
      email: email || 'finance@merchant.io',
      category: bizCategory,
      displayCurrency: currency,
      preferredToken: token,
    });
    onSuccess();
    onClose();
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

        {/* SIGN IN FORM */}
        {mode === 'signin' && (
          <form onSubmit={handleSignIn} className="mt-6 space-y-4 text-xs">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={googleLoading}
              className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-60 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md transition-colors cursor-pointer"
            >
              {googleLoading ? 'Authenticating...' : 'Continue with Google'}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#06110C]" />
              <span className="shrink mx-3 text-[10px] font-mono text-neutral-500 uppercase">
                or preview workspace
              </span>
              <div className="flex-grow border-t border-[#06110C]" />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Merchant Email</label>
              <input
                type="email"
                required
                placeholder="finance@merchant.io"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-100"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="submit"
                className="w-full py-2.5 rounded bg-[#06110C] border border-[#171717] hover:border-[#A31C18]/60 text-neutral-100 font-bold uppercase tracking-wider text-xs"
              >
                Open Demo Workspace
              </button>
            </div>

            <p className="text-center text-[11px] text-neutral-400 pt-2">
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="text-neutral-200 underline font-semibold"
              >
                Register Merchant
              </button>
            </p>
          </form>
        )}

        {/* REGISTRATION FORM */}
        {mode === 'register' && (
          <form onSubmit={handleStartRegister} className="mt-6 space-y-4 text-xs">
            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Business Email</label>
              <input
                type="email"
                required
                placeholder="contact@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-semibold mb-1">Create Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-100"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md mt-2"
            >
              Continue to Onboarding Setup
            </button>

            <p className="text-center text-[11px] text-neutral-400 pt-2">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setMode('signin')}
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
                <p className="text-neutral-400">What name should appear on customer invoices and checkout pages?</p>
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
                <p className="text-neutral-400">Tailors default invoice line items and transaction reports.</p>
                <select
                  value={bizCategory}
                  onChange={(e) => setBizCategory(e.target.value)}
                  className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-neutral-200 focus:outline-none focus:border-[#A31C18]"
                >
                  <option value="Infrastructure & SaaS">Infrastructure & Cloud SaaS</option>
                  <option value="E-Commerce & Digital Goods">E-Commerce & Retail</option>
                  <option value="Consulting & Independent Agency">Independent Contractor / Agency</option>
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
                <h4 className="text-sm font-bold text-neutral-100">3. Configure Display Currency</h4>
                <p className="text-neutral-400">Base reference currency for invoicing summaries.</p>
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
                <h4 className="text-sm font-bold text-neutral-100">4. Preferred Stablecoin Token</h4>
                <p className="text-neutral-400">Default token preset for generated payment links.</p>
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
                <h4 className="text-sm font-bold text-neutral-100">5. Connect Wallet (Optional)</h4>
                <p className="text-neutral-400">
                  Connect your Ethereum Sepolia wallet to receive direct payouts or skip for demo mode.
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
                  className="w-full py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 font-bold uppercase tracking-wider text-xs shadow-md mt-2"
                >
                  Complete Onboarding & Open Workspace
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
