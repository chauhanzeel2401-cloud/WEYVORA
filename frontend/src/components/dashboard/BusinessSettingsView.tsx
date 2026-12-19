/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Wallet,
  Coins,
  Bell,
  Trash2,
  Check,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { BusinessProfile, SupportedTokenSymbol } from '../../types/index.ts';
import { weyvoraStorage, SUPPORTED_TOKENS, SEPOLIA_CONFIG } from '../../services/storage.ts';
import { weyvoraWallet, WalletState } from '../../services/walletService.ts';
import { logOut } from '../../lib/firebase.ts';
import { truncateHash } from '../../utils/currency.ts';
import { validateAndNormalizeAddress } from '../../utils/address.ts';

interface BusinessSettingsViewProps {
  onSignOut: () => void;
  walletState: WalletState;
  appMode?: 'demo' | 'sepolia';
}

export const BusinessSettingsView: React.FC<BusinessSettingsViewProps> = ({
  onSignOut,
  walletState,
  appMode: propAppMode,
}) => {
  const activeMode = propAppMode || weyvoraStorage.getAppMode();
  const [profile, setProfile] = useState<BusinessProfile>(weyvoraStorage.getProfile(activeMode));
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [category, setCategory] = useState(profile.category);
  const [displayCurrency, setDisplayCurrency] = useState(profile.displayCurrency);
  const [preferredToken, setPreferredToken] = useState<SupportedTokenSymbol>(profile.preferredToken);
  const [settlementAddress, setSettlementAddress] = useState(profile.settlementAddress);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const syncFromStore = () => {
      const latest = weyvoraStorage.getProfile(activeMode);
      setProfile(latest);
      setName(latest.name);
      setEmail(latest.email);
      setCategory(latest.category);
      setDisplayCurrency(latest.displayCurrency);
      setPreferredToken(latest.preferredToken);
      setSettlementAddress(latest.settlementAddress);
    };
    syncFromStore();
    return weyvoraStorage.subscribe(syncFromStore);
  }, [activeMode]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const addressCheck = validateAndNormalizeAddress(
      settlementAddress,
      'Merchant settlement address',
      { allowZero: false }
    );
    if (!addressCheck.valid) {
      setSaveError(addressCheck.error);
      return;
    }

    try {
      const updated = await weyvoraStorage.updateProfileAsync(
        {
          name,
          email,
          category,
          displayCurrency,
          preferredToken,
          settlementAddress: addressCheck.address,
        },
        activeMode
      );
      setProfile(updated);
      setSettlementAddress(updated.settlementAddress);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save merchant profile settings.'
      );
    }
  };

  const handleResetDemoData = () => {
    if (confirm('Are you sure you want to restore original demonstration data? This resets demo invoices, transactions, and customers without affecting Sepolia data.')) {
      weyvoraStorage.resetToDemoData();
      window.location.reload();
    }
  };

  const handleClearSepoliaData = () => {
    if (confirm('Are you sure you want to purge all Sepolia test records? This resets Sepolia invoices, transactions, and customers to empty state without affecting Demo data.')) {
      weyvoraStorage.clearSepoliaData();
      window.location.reload();
    }
  };

  return (
    <div className="space-y-8 text-left max-w-4xl">
      {/* Top Header */}
      <div className="pb-4 border-b border-[#171717]">
        <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
          Business & Infrastructure Settings
        </h1>
        <p className="text-xs text-neutral-400 mt-0.5">
          Configure merchant vault addresses, default settlement tokens, and demonstration storage.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-lg bg-[#06110C] border border-[#171717] text-xs text-neutral-200 flex items-center gap-2">
          <Check size={14} className="text-neutral-100" />
          <span>Business profile settings successfully saved.</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-lg bg-[#06110C] border border-[#A31C18]/50 text-xs text-[#A31C18] flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Profile & Identity Section */}
      <form onSubmit={handleSaveProfile} className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-[#06110C]">
          <Building2 size={18} className="text-[#A31C18]" />
          <div>
            <h2 className="text-sm font-bold text-neutral-100">Merchant Profile & Identity</h2>
            <p className="text-xs text-neutral-400">Displayed on invoices and customer checkout pages</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">Finance Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">Business Sector</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">Display Currency</label>
            <select
              value={displayCurrency}
              onChange={(e) => setDisplayCurrency(e.target.value as any)}
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CAD">CAD ($)</option>
            </select>
          </div>
        </div>

        {/* Settlement Address & Token */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#06110C]">
          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">Preferred Settlement Token</label>
            <select
              value={preferredToken}
              onChange={(e) => setPreferredToken(e.target.value as SupportedTokenSymbol)}
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            >
              {SUPPORTED_TOKENS.map((t) => (
                <option key={t.symbol} value={t.symbol}>
                  {t.name} ({t.symbol})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-300 mb-1">
              Merchant Vault / Cold Settlement Address
            </label>
            <input
              type="text"
              value={settlementAddress}
              onChange={(e) => {
                setSettlementAddress(e.target.value);
                if (saveError) setSaveError(null);
              }}
              placeholder="0x71C94829fabc77b820D328904728f321A8929112"
              className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 rounded transition-all cursor-pointer shadow-md"
          >
            Save Changes
          </button>
        </div>
      </form>

      {/* Connected Wallet Section */}
      <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-[#06110C]">
          <Wallet size={18} className="text-[#A31C18]" />
          <div>
            <h2 className="text-sm font-bold text-neutral-100">Merchant Ethereum Wallet Integration</h2>
            <p className="text-xs text-neutral-400">Manage injected browser wallet authorization</p>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-3 font-mono text-xs">
          <div className="flex justify-between items-center">
            <span className="text-neutral-400">Connection State:</span>
            <span className="text-neutral-100 font-bold uppercase">
              {walletState.isConnected ? 'Connected' : 'Not Connected'}
            </span>
          </div>

          {walletState.isConnected && (
            <>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400">Account Address:</span>
                <span className="text-neutral-200">{walletState.address}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400">Network:</span>
                <span className="text-neutral-200">
                  {walletState.isSepolia ? 'Ethereum Sepolia (11155111)' : `Chain ID ${walletState.chainId}`}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400">Sepolia ETH Balance:</span>
                <span className="text-neutral-100">{walletState.balance} ETH</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          {walletState.isConnected ? (
            <button
              onClick={() => weyvoraWallet.disconnect()}
              className="px-4 py-2 rounded bg-[#06110C] border border-[#171717] hover:border-[#A31C18] text-neutral-300 text-xs font-mono"
            >
              Disconnect Wallet
            </button>
          ) : (
            <button
              onClick={() => weyvoraWallet.connect()}
              className="px-4 py-2 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 text-xs font-bold uppercase tracking-wider"
            >
              Connect MetaMask
            </button>
          )}

          {!walletState.isSepolia && walletState.isConnected && (
            <button
              onClick={() => weyvoraWallet.switchToSepolia()}
              className="px-4 py-2 rounded bg-[#06110C] border border-[#A31C18] text-neutral-200 text-xs font-mono"
            >
              Switch Network to Sepolia
            </button>
          )}
        </div>
      </div>

      {/* Demo State & Danger Zone */}
      <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
        <h2 className="text-sm font-bold text-neutral-100">Demonstration Data & Session</h2>
        <p className="text-xs text-neutral-400">
          Reset all invoices, customer records, and simulated transactions back to initial college demonstration seeds.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={handleResetDemoData}
            className="px-4 py-2 rounded bg-[#06110C] hover:bg-[#A31C18]/20 border border-[#A31C18]/40 text-[#A31C18] text-xs font-mono flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw size={13} />
            <span>Reset Demo Records</span>
          </button>

          <button
            onClick={handleClearSepoliaData}
            className="px-4 py-2 rounded bg-[#06110C] hover:bg-neutral-800 border border-[#171717] text-neutral-300 text-xs font-mono flex items-center gap-1.5 transition-colors"
          >
            <Trash2 size={13} />
            <span>Purge Sepolia Test Records</span>
          </button>

          <button
            onClick={() => {
              void logOut();
              onSignOut();
            }}
            className="px-4 py-2 rounded bg-[#06110C] border border-[#171717] hover:bg-[#171717] text-neutral-300 text-xs font-mono transition-colors"
          >
            Sign Out of Workspace
          </button>
        </div>
      </div>
    </div>
  );
};
