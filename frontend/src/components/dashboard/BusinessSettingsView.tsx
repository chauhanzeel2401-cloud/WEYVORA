/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Wallet,
  Coins,
  Trash2,
  Check,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { BusinessProfile, SupportedTokenSymbol } from '../../types/index.ts';
import { weyvoraStorage } from '../../services/storage.ts';
import { weyvoraWallet, WalletState } from '../../services/walletService.ts';
import { logOut } from '../../lib/firebase.ts';
import { truncateHash } from '../../utils/currency.ts';
import { validateAndNormalizeAddress } from '../../utils/address.ts';
import {
  DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS,
  DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS,
  SUPPORTED_NETWORKS,
  VERIFICATION_LABELS,
  getAllAvailableTokens,
  type RegistryToken,
} from '../../config/tokenRegistry.ts';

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
  const [acceptedChainIds, setAcceptedChainIds] = useState<number[]>(
    profile.acceptedChainIds?.length
      ? profile.acceptedChainIds
      : [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS]
  );
  const [acceptedTokenIds, setAcceptedTokenIds] = useState<string[]>(
    profile.acceptedTokenIds?.length
      ? profile.acceptedTokenIds
      : [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS]
  );
  const [customTokens, setCustomTokens] = useState<RegistryToken[]>(profile.customTokens || []);
  const [defaultTokenId, setDefaultTokenId] = useState<string>(
    profile.defaultTokenId || 'sepolia:usdc-circle'
  );

  // Custom ERC-20 verification workflow
  const [customChainId, setCustomChainId] = useState<number>(11155111);
  const [customContractInput, setCustomContractInput] = useState('');
  const [isVerifyingCustom, setIsVerifyingCustom] = useState(false);
  const [customTokenFeedback, setCustomTokenFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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
      setAcceptedChainIds(
        latest.acceptedChainIds?.length
          ? latest.acceptedChainIds
          : [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS]
      );
      setAcceptedTokenIds(
        latest.acceptedTokenIds?.length
          ? latest.acceptedTokenIds
          : [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS]
      );
      setCustomTokens(latest.customTokens || []);
      setDefaultTokenId(latest.defaultTokenId || 'sepolia:usdc-circle');
    };
    syncFromStore();
    return weyvoraStorage.subscribe(syncFromStore);
  }, [activeMode]);

  const allAvailableTokens = getAllAvailableTokens(customTokens);
  const enabledTokenObjects = allAvailableTokens.filter(
    (t) => acceptedTokenIds.includes(t.id) && acceptedChainIds.includes(t.chainId)
  );

  const handleToggleNetwork = (chainId: number) => {
    setAcceptedChainIds((prev) => {
      if (prev.includes(chainId)) {
        if (prev.length === 1) return prev; // keep at least one network active
        return prev.filter((id) => id !== chainId);
      }
      return [...prev, chainId];
    });
  };

  const handleToggleToken = (token: RegistryToken) => {
    setAcceptedTokenIds((prev) => {
      if (prev.includes(token.id)) {
        const remaining = prev.filter((id) => id !== token.id);
        if (remaining.length === 0) return prev;
        if (defaultTokenId === token.id) {
          const fallback = allAvailableTokens.find((t) => remaining.includes(t.id));
          if (fallback) {
            setDefaultTokenId(fallback.id);
            setPreferredToken(fallback.symbol as SupportedTokenSymbol);
          }
        }
        return remaining;
      }
      return [...prev, token.id];
    });
  };

  const handleVerifyAndAddCustomToken = async () => {
    setCustomTokenFeedback(null);
    const addrCheck = validateAndNormalizeAddress(
      customContractInput,
      'Custom token contract address',
      { allowZero: false }
    );
    if (!addrCheck.valid) {
      setCustomTokenFeedback({ type: 'error', message: addrCheck.error });
      return;
    }

    setIsVerifyingCustom(true);
    try {
      const res = await weyvoraStorage.verifyCustomTokenAsync(customChainId, addrCheck.address);
      const verifiedToken = res.token;

      if (!res.alreadyInRegistry) {
        setCustomTokens((prev) => {
          const exists = prev.some(
            (t) =>
              t.chainId === verifiedToken.chainId &&
              t.contractAddress.toLowerCase() === verifiedToken.contractAddress.toLowerCase()
          );
          return exists ? prev : [...prev, verifiedToken];
        });
      }

      setAcceptedChainIds((prev) =>
        prev.includes(verifiedToken.chainId) ? prev : [...prev, verifiedToken.chainId]
      );
      setAcceptedTokenIds((prev) =>
        prev.includes(verifiedToken.id) ? prev : [...prev, verifiedToken.id]
      );
      setCustomContractInput('');
      setCustomTokenFeedback({
        type: 'success',
        message: res.alreadyInRegistry
          ? `Already in verified registry: ${verifiedToken.displayName} (${verifiedToken.decimals} decimals). Enabled for your workspace — click Save Changes to persist.`
          : `Verified on-chain: ${verifiedToken.displayName} · ${verifiedToken.symbol} · ${verifiedToken.decimals} decimals. Click Save Changes to persist.`,
      });
    } catch (err: unknown) {
      setCustomTokenFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to verify contract on-chain.',
      });
    } finally {
      setIsVerifyingCustom(false);
    }
  };

  const handleRemoveCustomToken = (tokenId: string) => {
    setCustomTokens((prev) => prev.filter((t) => t.id !== tokenId));
    setAcceptedTokenIds((prev) => prev.filter((id) => id !== tokenId));
  };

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

    const activeTokenIds = acceptedTokenIds.filter((id) => {
      const tok = allAvailableTokens.find((t) => t.id === id);
      return tok && acceptedChainIds.includes(tok.chainId);
    });
    if (activeTokenIds.length === 0) {
      setSaveError('Enable at least one verified token on an accepted network before saving.');
      return;
    }

    const effectiveDefaultToken =
      allAvailableTokens.find((t) => t.id === defaultTokenId && activeTokenIds.includes(t.id)) ||
      allAvailableTokens.find((t) => t.id === activeTokenIds[0]);

    setIsSaving(true);
    try {
      const updated = await weyvoraStorage.updateProfileAsync(
        {
          name,
          email,
          category,
          displayCurrency,
          preferredToken: (effectiveDefaultToken?.symbol || preferredToken) as SupportedTokenSymbol,
          settlementAddress: addressCheck.address,
          acceptedChainIds,
          acceptedTokenIds: activeTokenIds,
          customTokens,
          defaultChainId: effectiveDefaultToken?.chainId || 11155111,
          defaultTokenId: effectiveDefaultToken?.id || activeTokenIds[0],
        },
        activeMode
      );
      setProfile(updated);
      setSettlementAddress(updated.settlementAddress);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save merchant profile settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDemoData = () => {
    if (
      confirm(
        'Are you sure you want to restore original demonstration data? This resets demo invoices, transactions, and customers without affecting Sepolia data.'
      )
    ) {
      weyvoraStorage.resetToDemoData();
      window.location.reload();
    }
  };

  const handleClearSepoliaData = () => {
    if (
      confirm(
        'Are you sure you want to purge all Sepolia test records? This resets Sepolia invoices, transactions, and customers to empty state without affecting Demo data.'
      )
    ) {
      weyvoraStorage.clearSepoliaData();
      window.location.reload();
    }
  };

  return (
    <div className="space-y-8 text-left max-w-4xl">
      {/* Top Header */}
      <div className="pb-4 border-b border-white/10">
        <h1 className="text-xl font-bold text-[#F3F8FA] tracking-tight">
          Business & Infrastructure Settings
        </h1>
        <p className="text-xs text-[#CDE0E8]/65 mt-0.5">
          Configure merchant vault addresses, accepted blockchain networks, and verified stablecoin contracts.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-xl glass-tint-teal text-xs text-[#F3F8FA] flex items-center gap-2">
          <Check size={14} className="text-[#1686A8]" />
          <span>Business profile and payment token settings saved.</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-xl glass-tint-crimson text-xs text-[#F3F8FA] flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0 text-[#D71927]" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Profile, Vault, Networks & Verified Token Configuration Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <div className="p-6 rounded-2xl glass-surface space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <Building2 size={18} className="text-[#1686A8]" />
            <div>
              <h2 className="text-sm font-bold text-[#F3F8FA]">Merchant Profile & Identity</h2>
              <p className="text-xs text-[#CDE0E8]/65">
                Displayed on invoices and customer checkout pages
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Business Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Finance Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Business Sector
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Display Currency
              </label>
              <select
                value={displayCurrency}
                onChange={(e) => setDisplayCurrency(e.target.value as BusinessProfile['displayCurrency'])}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
                Default Settlement Token
              </label>
              <select
                value={defaultTokenId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setDefaultTokenId(nextId);
                  const found = allAvailableTokens.find((t) => t.id === nextId);
                  if (found) setPreferredToken(found.symbol as SupportedTokenSymbol);
                }}
                className="w-full glass-input rounded-lg px-3 py-2 text-xs"
              >
                {enabledTokenObjects.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.displayName} · {t.networkName.replace('Ethereum ', '')} ({truncateHash(t.contractAddress)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E8F1F5] mb-1">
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
                className="w-full glass-input rounded-lg px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* Multi-Network & Verified Token Registry Configuration */}
        <div className="p-6 rounded-2xl glass-surface space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <Coins size={18} className="text-[#8B5A3C]" />
            <div>
              <h2 className="text-sm font-bold text-[#F3F8FA]">
                Accepted Networks & Verified Tokens
              </h2>
              <p className="text-xs text-[#CDE0E8]/65">
                Select exact contract deployments accepted for new invoices. Changing these never modifies existing invoices.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {SUPPORTED_NETWORKS.map((network) => {
              const isNetEnabled = acceptedChainIds.includes(network.chainId);
              const networkTokens = allAvailableTokens.filter((t) => t.chainId === network.chainId);
              return (
                <div
                  key={network.chainId}
                  className="p-4 rounded-xl glass-inset space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isNetEnabled}
                        onChange={() => handleToggleNetwork(network.chainId)}
                        className="accent-[#1686A8]"
                      />
                      <span className="text-xs font-bold text-[#F3F8FA]">{network.name}</span>
                      <span className="text-[10px] font-mono text-[#CDE0E8]/60">
                        Chain ID {network.chainId}
                      </span>
                    </label>
                    <span
                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-md ${
                        network.isTestnet
                          ? 'glass-tint-cocoa text-[#F4E6DC]'
                          : 'glass-tint-teal text-[#E8F1F5]'
                      }`}
                    >
                      {network.isTestnet ? 'TESTNET' : 'REAL FUNDS'}
                    </span>
                  </div>

                  {isNetEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/10">
                      {networkTokens.map((token) => {
                        const checked = acceptedTokenIds.includes(token.id);
                        return (
                          <div
                            key={token.id}
                            className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 transition-colors ${
                              checked
                                ? 'glass-tint-teal'
                                : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                            }`}
                          >
                            <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleToken(token)}
                                className="accent-[#1686A8] mt-0.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#F3F8FA] truncate">
                                  {token.displayName}
                                </p>
                                <p className="text-[10px] font-mono text-[#CDE0E8]/65 mt-0.5">
                                  {token.tokenType === 'native'
                                    ? `Native · ${token.decimals} dec`
                                    : `${truncateHash(token.contractAddress)} · ${token.decimals} dec`}
                                </p>
                                <span className="inline-flex items-center gap-1 mt-1 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/10 text-[#E8F1F5]">
                                  <ShieldCheck size={9} className="text-[#1686A8]" />
                                  {VERIFICATION_LABELS[token.verificationStatus]}
                                </span>
                              </div>
                            </label>
                            {token.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomToken(token.id)}
                                className="text-[#CDE0E8]/55 hover:text-[#D71927] p-1 shrink-0 cursor-pointer transition-colors"
                                title="Remove custom token"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Safe Custom ERC-20 Verification Workflow */}
          <div className="p-4 rounded-xl glass-inset space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#F3F8FA]">
                Add Custom Verified ERC-20 Token
              </p>
              <p className="text-[11px] text-[#CDE0E8]/65 mt-0.5">
                Enter an ERC-20 contract address to verify bytecode, symbol, and decimals directly on-chain before enabling it.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={customChainId}
                onChange={(e) => setCustomChainId(Number(e.target.value))}
                className="glass-input rounded-lg px-3 py-2 text-xs font-mono"
              >
                {SUPPORTED_NETWORKS.map((net) => (
                  <option key={net.chainId} value={net.chainId}>
                    {net.shortName} ({net.chainId})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customContractInput}
                onChange={(e) => setCustomContractInput(e.target.value)}
                placeholder="0x... ERC-20 contract address"
                className="flex-1 glass-input rounded-lg px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={isVerifyingCustom || !customContractInput.trim()}
                onClick={handleVerifyAndAddCustomToken}
                className="px-4 py-2 rounded-lg glass-btn-ghost border-teal-subtle disabled:opacity-50 text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {isVerifyingCustom ? (
                  <RefreshCw size={12} className="animate-spin text-[#1686A8]" />
                ) : (
                  <Plus size={12} className="text-[#1686A8]" />
                )}
                <span>{isVerifyingCustom ? 'Verifying...' : 'Verify On-Chain'}</span>
              </button>
            </div>
            {customTokenFeedback && (
              <p
                className={`text-[11px] font-mono ${
                  customTokenFeedback.type === 'success' ? 'text-[#1686A8]' : 'text-[#D71927]'
                }`}
              >
                {customTokenFeedback.message}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-bold uppercase tracking-wider glass-btn-primary disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>

      {/* Connected Wallet Section */}
      <div className="p-6 rounded-2xl glass-surface space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <Wallet size={18} className="text-[#1686A8]" />
          <div>
            <h2 className="text-sm font-bold text-[#F3F8FA]">
              Merchant Ethereum Wallet Integration
            </h2>
            <p className="text-xs text-[#CDE0E8]/65">Manage injected browser wallet authorization</p>
          </div>
        </div>

        <div className="p-4 rounded-xl glass-inset space-y-3 font-mono text-xs">
          <div className="flex justify-between items-center">
            <span className="text-[#CDE0E8]/65">Connection State:</span>
            <span className={`font-bold uppercase ${walletState.isConnected ? 'text-[#1686A8]' : 'text-[#CDE0E8]/70'}`}>
              {walletState.isConnected ? 'Connected' : 'Not Connected'}
            </span>
          </div>

          {walletState.isConnected && (
            <>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#CDE0E8]/65">Account Address:</span>
                <span className="text-[#F3F8FA] truncate">{walletState.address}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#CDE0E8]/65">Network:</span>
                <span className="text-[#E8F1F5]">
                  {walletState.isSepolia
                    ? 'Ethereum Sepolia (11155111)'
                    : walletState.chainId === 1
                    ? 'Ethereum Mainnet (1)'
                    : `Chain ID ${walletState.chainId}`}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#CDE0E8]/65">Native ETH Balance:</span>
                <span className="text-[#F3F8FA]">{walletState.balance} ETH</span>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {walletState.isConnected ? (
            <button
              onClick={() => weyvoraWallet.disconnect()}
              className="px-4 py-2 rounded-lg glass-btn-ghost text-xs font-mono cursor-pointer hover:border-[#D71927]/50"
            >
              Disconnect Wallet
            </button>
          ) : (
            <button
              onClick={() => weyvoraWallet.connect()}
              className="px-4 py-2 rounded-lg glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Connect MetaMask
            </button>
          )}

          {!walletState.isSepolia && walletState.isConnected && (
            <button
              onClick={() => weyvoraWallet.switchToSepolia()}
              className="px-4 py-2 rounded-lg glass-tint-crimson text-[#F3F8FA] text-xs font-mono cursor-pointer hover:bg-[#D71927]/25 transition-colors"
            >
              Switch Network to Sepolia
            </button>
          )}
        </div>
      </div>

      {/* Demo State & Danger Zone */}
      <div className="p-6 rounded-2xl glass-surface border-crimson-subtle space-y-4">
        <h2 className="text-sm font-bold text-[#F3F8FA]">Demonstration Data & Session</h2>
        <p className="text-xs text-[#CDE0E8]/65">
          Reset all invoices, customer records, and simulated transactions back to initial demonstration seeds.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={handleResetDemoData}
            className="px-4 py-2 rounded-lg glass-tint-crimson hover:bg-[#D71927]/25 text-[#F3F8FA] text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} className="text-[#D71927]" />
            <span>Reset Demo Records</span>
          </button>

          <button
            onClick={handleClearSepoliaData}
            className="px-4 py-2 rounded-lg glass-tint-cocoa hover:bg-[#8B5A3C]/30 text-[#F4E6DC] text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 size={13} className="text-[#8B5A3C]" />
            <span>Purge Sepolia Test Records</span>
          </button>

          <button
            onClick={() => {
              void logOut();
              onSignOut();
            }}
            className="px-4 py-2 rounded-lg glass-btn-ghost text-xs font-mono cursor-pointer"
          >
            Sign Out of Workspace
          </button>
        </div>
      </div>
    </div>
  );
};
