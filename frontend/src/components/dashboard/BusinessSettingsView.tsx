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
      <div className="pb-4 border-b border-[#171717]">
        <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
          Business & Infrastructure Settings
        </h1>
        <p className="text-xs text-neutral-400 mt-0.5">
          Configure merchant vault addresses, accepted blockchain networks, and verified stablecoin contracts.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-lg bg-[#06110C] border border-[#171717] text-xs text-neutral-200 flex items-center gap-2">
          <Check size={14} className="text-neutral-100" />
          <span>Business profile and payment token settings saved.</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-lg bg-[#06110C] border border-[#A31C18]/50 text-xs text-[#A31C18] flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Profile, Vault, Networks & Verified Token Configuration Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-[#06110C]">
            <Building2 size={18} className="text-[#A31C18]" />
            <div>
              <h2 className="text-sm font-bold text-neutral-100">Merchant Profile & Identity</h2>
              <p className="text-xs text-neutral-400">
                Displayed on invoices and customer checkout pages
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Business Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Finance Email
              </label>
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
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Business Sector
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Display Currency
              </label>
              <select
                value={displayCurrency}
                onChange={(e) => setDisplayCurrency(e.target.value as BusinessProfile['displayCurrency'])}
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#06110C]">
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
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
                className="w-full bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              >
                {enabledTokenObjects.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.displayName} · {t.networkName.replace('Ethereum ', '')} ({truncateHash(t.contractAddress)})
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
        </div>

        {/* Multi-Network & Verified Token Registry Configuration */}
        <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#06110C]">
            <Coins size={18} className="text-[#A31C18]" />
            <div>
              <h2 className="text-sm font-bold text-neutral-100">
                Accepted Networks & Verified Tokens
              </h2>
              <p className="text-xs text-neutral-400">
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
                  className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isNetEnabled}
                        onChange={() => handleToggleNetwork(network.chainId)}
                        className="accent-[#A31C18]"
                      />
                      <span className="text-xs font-bold text-neutral-100">{network.name}</span>
                      <span className="text-[10px] font-mono text-neutral-400">
                        Chain ID {network.chainId}
                      </span>
                    </label>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#171717] text-neutral-300">
                      {network.isTestnet ? 'TESTNET' : 'REAL FUNDS'}
                    </span>
                  </div>

                  {isNetEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#171717]">
                      {networkTokens.map((token) => {
                        const checked = acceptedTokenIds.includes(token.id);
                        return (
                          <div
                            key={token.id}
                            className={`p-2.5 rounded border text-xs flex items-start justify-between gap-2 ${
                              checked
                                ? 'bg-[#171717] border-[#A31C18]/50'
                                : 'bg-[#06110C] border-[#171717]'
                            }`}
                          >
                            <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleToken(token)}
                                className="accent-[#A31C18] mt-0.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-neutral-100 truncate">
                                  {token.displayName}
                                </p>
                                <p className="text-[10px] font-mono text-neutral-400 mt-0.5">
                                  {token.tokenType === 'native'
                                    ? `Native · ${token.decimals} dec`
                                    : `${truncateHash(token.contractAddress)} · ${token.decimals} dec`}
                                </p>
                                <span className="inline-flex items-center gap-1 mt-1 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#06110C] text-neutral-300">
                                  <ShieldCheck size={9} className="text-[#A31C18]" />
                                  {VERIFICATION_LABELS[token.verificationStatus]}
                                </span>
                              </div>
                            </label>
                            {token.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomToken(token.id)}
                                className="text-neutral-500 hover:text-[#A31C18] p-1 shrink-0 cursor-pointer"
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
          <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-3">
            <div>
              <p className="text-xs font-semibold text-neutral-200">
                Add Custom Verified ERC-20 Token
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Enter an ERC-20 contract address to verify bytecode, symbol, and decimals directly on-chain before enabling it.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={customChainId}
                onChange={(e) => setCustomChainId(Number(e.target.value))}
                className="bg-[#171717] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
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
                className="flex-1 bg-[#171717] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
              <button
                type="button"
                disabled={isVerifyingCustom || !customContractInput.trim()}
                onClick={handleVerifyAndAddCustomToken}
                className="px-4 py-2 rounded bg-[#171717] hover:bg-[#06110C] border border-[#A31C18]/50 disabled:opacity-50 text-xs font-mono text-neutral-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {isVerifyingCustom ? (
                  <RefreshCw size={12} className="animate-spin" />
                ) : (
                  <Plus size={12} />
                )}
                <span>{isVerifyingCustom ? 'Verifying...' : 'Verify On-Chain'}</span>
              </button>
            </div>
            {customTokenFeedback && (
              <p
                className={`text-[11px] font-mono ${
                  customTokenFeedback.type === 'success' ? 'text-neutral-200' : 'text-[#A31C18]'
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
              className="px-5 py-2 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-50 rounded transition-all cursor-pointer shadow-md"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>

      {/* Connected Wallet Section */}
      <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-[#06110C]">
          <Wallet size={18} className="text-[#A31C18]" />
          <div>
            <h2 className="text-sm font-bold text-neutral-100">
              Merchant Ethereum Wallet Integration
            </h2>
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
                  {walletState.isSepolia
                    ? 'Ethereum Sepolia (11155111)'
                    : walletState.chainId === 1
                    ? 'Ethereum Mainnet (1)'
                    : `Chain ID ${walletState.chainId}`}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-400">Native ETH Balance:</span>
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
          Reset all invoices, customer records, and simulated transactions back to initial demonstration seeds.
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
