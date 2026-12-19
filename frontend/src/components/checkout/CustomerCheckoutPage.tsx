/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Wallet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Copy,
  Check,
  Clock,
  ArrowLeft,
  RefreshCw,
  Lock,
  User,
  Building2,
  Info,
} from 'lucide-react';
import type {
  BusinessProfile,
  Invoice,
  PaymentLink,
  SupportedTokenSymbol,
} from '../../types/index.ts';
import { weyvoraStorage, SEPOLIA_CONFIG, SUPPORTED_TOKENS } from '../../services/storage.ts';
import { weyvoraWallet, WalletState } from '../../services/walletService.ts';
import { weyvoraVerification } from '../../services/verificationService.ts';
import { truncateHash } from '../../utils/currency.ts';
import { validateAndNormalizeAddress } from '../../utils/address.ts';
import { buildInvoicePaymentUrl, buildPaymentLinkUrl } from '../../utils/routing.ts';
import {
  VERIFICATION_LABELS,
  buildCustomTokenId,
  findRegistryTokenByAddress,
  findRegistryTokenById,
  getNetworkByChainId,
  matchWalletBalancesToInvoice,
  resolveDefaultTokenForSymbol,
  type DetectedTokenBalance,
  type InvoiceTokenMatchTarget,
  type RegistryToken,
} from '../../config/tokenRegistry.ts';
import { WeyvoraLogo } from '../brand/WeyvoraLogo.tsx';

interface CustomerCheckoutPageProps {
  invoiceId?: string;
  paymentLinkId?: string;
  onBackToApp: () => void;
}

export const CustomerCheckoutPage: React.FC<CustomerCheckoutPageProps> = ({
  invoiceId,
  paymentLinkId,
  onBackToApp,
}) => {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [paymentLink, setPaymentLink] = useState<PaymentLink | null>(null);
  const [merchantProfile, setMerchantProfile] = useState<BusinessProfile>(
    weyvoraStorage.getProfile()
  );
  const [resolvedMode, setResolvedMode] = useState<'demo' | 'sepolia'>(
    weyvoraStorage.getAppMode()
  );
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(invoiceId || paymentLinkId));
  const [lookupErrorState, setLookupErrorState] = useState<
    null | { type: 'not_found' | 'backend_unavailable'; message: string }
  >(null);
  const [walletState, setWalletState] = useState<WalletState>(weyvoraWallet.getState());

  // Payment execution state
  const [paymentMode, setPaymentMode] = useState<'demo' | 'blockchain'>(
    weyvoraStorage.getAppMode() === 'sepolia' ? 'blockchain' : 'demo'
  );
  const [processingState, setProcessingState] = useState<
    'idle' | 'submitting' | 'verifying' | 'confirmed' | 'failed'
  >('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [confirmedTxHash, setConfirmedTxHash] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedVault, setCopiedVault] = useState(false);
  const [selectedToken, setSelectedToken] = useState<SupportedTokenSymbol>('USDC');
  const [customAmount, setCustomAmount] = useState<string>('');
  const [detectedBalances, setDetectedBalances] = useState<DetectedTokenBalance[]>([]);
  const [isDetectingBalances, setIsDetectingBalances] = useState<boolean>(false);
  const [activePaymentTokenId, setActivePaymentTokenId] = useState<string | null>(null);
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState<boolean>(false);

  useEffect(() => {
    const unsub = weyvoraWallet.subscribe(setWalletState);
    return unsub;
  }, []);

  const loadCheckoutTarget = useCallback(
    async (showSpinner: boolean) => {
      if (!invoiceId && !paymentLinkId) {
        setIsLoading(false);
        setLookupErrorState({
          type: 'not_found',
          message: 'No invoice or payment link identifier was specified in the URL.',
        });
        return;
      }

      if (showSpinner) {
        setIsLoading(true);
      }

      if (invoiceId) {
        const result = await weyvoraStorage.lookupInvoiceForCheckout(invoiceId);
        if (result.status === 'found') {
          const { invoice: foundInv, merchantProfile: profile, mode } = result.data;
          setInvoice(foundInv);
          setPaymentLink(null);
          setMerchantProfile(profile);
          setResolvedMode(mode);
          setSelectedToken(foundInv.tokenSymbol);
          setActivePaymentTokenId((prev) =>
            prev && foundInv.acceptedTokenIds?.some((id) => id.toLowerCase() === prev.toLowerCase())
              ? prev
              : null
          );
          setLookupErrorState(null);

          if (foundInv.paymentMode === 'blockchain' || mode === 'sepolia') {
            setPaymentMode('blockchain');
          } else {
            setPaymentMode('demo');
          }

          if (foundInv.status === 'paid' && foundInv.paymentHash) {
            setConfirmedTxHash(foundInv.paymentHash);
            setProcessingState('confirmed');
          }
        } else {
          setInvoice(null);
          setLookupErrorState({
            type: result.status,
            message: result.message,
          });
        }
        setIsLoading(false);
        return;
      }

      if (paymentLinkId) {
        const result = await weyvoraStorage.lookupPaymentLinkForCheckout(paymentLinkId);
        if (result.status === 'found') {
          const { paymentLink: foundLink, merchantProfile: profile, mode } = result.data;
          setPaymentLink(foundLink);
          setInvoice(null);
          setMerchantProfile(profile);
          setResolvedMode(mode);
          setSelectedToken(foundLink.tokenSymbol);
          setPaymentMode(mode === 'sepolia' ? 'blockchain' : 'demo');
          setLookupErrorState(null);
          if (foundLink.amount > 0) {
            setCustomAmount((prev) => prev || foundLink.amount.toString());
          }
        } else {
          setPaymentLink(null);
          setLookupErrorState({
            type: result.status,
            message: result.message,
          });
        }
        setIsLoading(false);
      }
    },
    [invoiceId, paymentLinkId]
  );

  useEffect(() => {
    void loadCheckoutTarget(true);
    const unsub = weyvoraStorage.subscribe(() => {
      void loadCheckoutTarget(false);
    });
    return unsub;
  }, [loadCheckoutTarget]);

  // Multi-network & immutable invoice token snapshot resolution
  const merchantCustomTokens = merchantProfile.customTokens || [];
  const invoiceChainId = invoice?.chainId || merchantProfile.defaultChainId || SEPOLIA_CONFIG.chainId;
  const invoiceNetwork = getNetworkByChainId(invoiceChainId);
  const invoiceNetworkName =
    invoice?.network || invoiceNetwork?.name || `Chain ID ${invoiceChainId}`;

  const fallbackSymbol: SupportedTokenSymbol = invoice
    ? invoice.tokenSymbol
    : paymentLink
    ? paymentLink.tokenSymbol
    : selectedToken;

  const primaryRegistryMatch: RegistryToken | null = invoice
    ? findRegistryTokenByAddress(invoiceChainId, invoice.tokenAddress, merchantCustomTokens) ||
      findRegistryTokenById(invoice.tokenId, merchantCustomTokens)
    : resolveDefaultTokenForSymbol(
        invoiceChainId,
        fallbackSymbol,
        merchantProfile.acceptedTokenIds,
        merchantCustomTokens
      );

  const legacyFallbackToken =
    SUPPORTED_TOKENS.find((t) => t.symbol === fallbackSymbol) || SUPPORTED_TOKENS[0];

  const primaryToken: RegistryToken = primaryRegistryMatch || {
    id:
      invoice?.tokenId ||
      buildCustomTokenId(
        invoiceChainId,
        invoice?.tokenAddress || legacyFallbackToken.contractAddress
      ),
    chainId: invoiceChainId,
    networkName: invoiceNetworkName,
    symbol: invoice?.tokenSymbol || legacyFallbackToken.symbol,
    displayName: `${invoice?.tokenSymbol || legacyFallbackToken.symbol} (Snapshot)`,
    contractAddress: invoice?.tokenAddress || legacyFallbackToken.contractAddress,
    decimals: invoice?.tokenDecimals ?? legacyFallbackToken.decimals,
    tokenType:
      (invoice?.tokenAddress || legacyFallbackToken.contractAddress).toLowerCase() ===
      '0x0000000000000000000000000000000000000000'
        ? 'native'
        : 'erc20',
    verificationStatus: invoice?.tokenVerificationStatus || 'custom_verified',
    paymentSupported: Boolean(invoice?.tokenAddress),
    isTestnet: invoiceNetwork?.isTestnet ?? true,
  };

  const acceptedTokenIdList: string[] = invoice
    ? Array.from(
        new Set(
          [primaryToken.id, ...(invoice.acceptedTokenIds || [])].filter(Boolean)
        )
      )
    : [primaryToken.id];

  // Active payment token defaults to primary invoice token and can only switch to explicitly accepted tokens
  const selectedAcceptedToken: RegistryToken = (() => {
    if (!activePaymentTokenId) return primaryToken;
    const isAllowed = acceptedTokenIdList.some(
      (id) => id.toLowerCase() === activePaymentTokenId.toLowerCase()
    );
    if (!isAllowed) return primaryToken;
    return findRegistryTokenById(activePaymentTokenId, merchantCustomTokens) || primaryToken;
  })();

  const effectiveToken: SupportedTokenSymbol = selectedAcceptedToken.symbol;
  const effectiveTokenAddress = selectedAcceptedToken.contractAddress;
  const effectiveTokenDecimals = selectedAcceptedToken.decimals;
  const isEffectiveNative =
    selectedAcceptedToken.tokenType === 'native' ||
    effectiveTokenAddress.toLowerCase() === '0x0000000000000000000000000000000000000000';

  const payableAmount = invoice
    ? invoice.amount
    : parseFloat(customAmount) || (paymentLink?.amount ?? 0);

  const isLiveSepoliaInvoice =
    invoice?.paymentMode === 'blockchain' || resolvedMode === 'sepolia';
  const isInvoicePaid = invoice?.status === 'paid';
  const isInvoiceCancelled = invoice?.status === 'cancelled';
  const isLinkDisabled = Boolean(paymentLink && !paymentLink.isActive);

  const shareableUrl = invoice
    ? buildInvoicePaymentUrl(invoice.id)
    : paymentLink
    ? buildPaymentLinkUrl(paymentLink.id)
    : '';

  const rawRecipientAddress =
    invoice?.recipientAddress || merchantProfile.settlementAddress || '';
  const recipientValidation = validateAndNormalizeAddress(
    rawRecipientAddress,
    'Merchant settlement address',
    { allowZero: false }
  );
  const tokenValidation = validateAndNormalizeAddress(
    effectiveTokenAddress,
    'Token contract address',
    { allowZero: isEffectiveNative }
  );
  const recipientAddress = recipientValidation.valid
    ? recipientValidation.address
    : rawRecipientAddress;
  const canonicalTokenAddress = tokenValidation.valid
    ? tokenValidation.address
    : effectiveTokenAddress;
  const checkoutAddressError = !recipientValidation.valid
    ? recipientValidation.error
    : !tokenValidation.valid
    ? tokenValidation.error
    : !invoiceNetwork
    ? `Unsupported blockchain network (Chain ID ${invoiceChainId}).`
    : null;
  const displayMerchantName = invoice?.merchantName || merchantProfile.name;

  // Real on-chain token balance detection when wallet is connected
  const refreshWalletBalances = useCallback(async () => {
    if (!walletState.isConnected || !walletState.address || !invoiceNetwork) {
      setDetectedBalances([]);
      return;
    }
    setIsDetectingBalances(true);
    try {
      const results = await weyvoraWallet.detectWalletTokenBalances(
        walletState.address,
        invoiceChainId,
        merchantCustomTokens
      );
      setDetectedBalances(results);
    } catch {
      setDetectedBalances([]);
    } finally {
      setIsDetectingBalances(false);
    }
  }, [
    walletState.isConnected,
    walletState.address,
    invoiceChainId,
    invoiceNetwork,
    merchantProfile.customTokens,
  ]);

  useEffect(() => {
    if (walletState.isConnected && walletState.address) {
      void refreshWalletBalances();
    } else {
      setDetectedBalances([]);
    }
  }, [walletState.isConnected, walletState.address, walletState.chainId, invoiceChainId, invoice?.id]);

  // Match real detected wallet balances strictly against invoice snapshot (by chainId + contractAddress)
  const targetInvoiceSnapshot: InvoiceTokenMatchTarget = {
    chainId: invoiceChainId,
    tokenSymbol: primaryToken.symbol,
    tokenAddress: primaryToken.contractAddress,
    tokenDecimals: primaryToken.decimals,
    tokenId: primaryToken.id,
    acceptedTokenIds: acceptedTokenIdList,
    amount: payableAmount,
  };

  const matchResult = matchWalletBalancesToInvoice(
    targetInvoiceSnapshot,
    walletState.isConnected ? walletState.chainId : null,
    detectedBalances,
    merchantCustomTokens
  );

  const selectedTokenBalanceEntry: DetectedTokenBalance | null =
    detectedBalances.find(
      (b) =>
        b.token.chainId === invoiceChainId &&
        b.token.contractAddress.toLowerCase() === canonicalTokenAddress.toLowerCase()
    ) || null;

  const selectedTokenRequiredUnits = matchWalletBalancesToInvoice(
    {
      chainId: invoiceChainId,
      tokenSymbol: selectedAcceptedToken.symbol,
      tokenAddress: selectedAcceptedToken.contractAddress,
      tokenDecimals: selectedAcceptedToken.decimals,
      tokenId: selectedAcceptedToken.id,
      acceptedTokenIds: [selectedAcceptedToken.id],
      amount: payableAmount,
    },
    walletState.isConnected ? walletState.chainId : null,
    detectedBalances,
    merchantCustomTokens
  );

  const isSelectedTokenShortfall = Boolean(
    walletState.isConnected &&
      selectedTokenBalanceEntry &&
      !selectedTokenBalanceEntry.error &&
      payableAmount > 0 &&
      selectedTokenRequiredUnits.requiredUnits !== null &&
      selectedTokenBalanceEntry.rawBalance < selectedTokenRequiredUnits.requiredUnits
  );

  const isWrongNetwork = Boolean(
    walletState.isConnected && walletState.chainId !== invoiceChainId
  );

  const handleSwitchToInvoiceNetwork = async () => {
    setIsSwitchingNetwork(true);
    try {
      await weyvoraWallet.switchNetwork(invoiceChainId);
      await refreshWalletBalances();
    } finally {
      setIsSwitchingNetwork(false);
    }
  };

  // Handle Simulated Demo Payment (strictly prohibited for live/Sepolia records)
  const handleExecuteDemoPayment = async () => {
    if (isLiveSepoliaInvoice) {
      setProcessingState('failed');
      setStatusMessage(
        'Demo simulation is disabled for Ethereum Sepolia invoices. Please pay via MetaMask.'
      );
      return;
    }

    if (payableAmount <= 0) {
      setProcessingState('failed');
      setStatusMessage('Please enter a valid payment amount.');
      return;
    }

    setProcessingState('submitting');
    setStatusMessage(`Step 1/3: Generating simulated ${effectiveToken} transaction signature...`);

    await new Promise((r) => setTimeout(r, 700));
    setProcessingState('verifying');
    setStatusMessage('Step 2/3: Verifying settlement record with merchant backend...');

    const mockHash = `0x${Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('')}`;
    const payerAddr = '0x38F1C4E280A19F8803E746C422894E412F0B9A10';

    if (invoice) {
      const settleRes = await weyvoraStorage.settleInvoicePaymentAsync(invoice.id, {
        transactionHash: mockHash,
        payerAddress: payerAddr,
        executionMode: 'demo',
      });

      if (!settleRes.ok || !settleRes.invoice) {
        setProcessingState('failed');
        setStatusMessage(settleRes.error || 'Server payment verification failed.');
        return;
      }

      setInvoice(settleRes.invoice);
      setConfirmedTxHash(mockHash);
      setProcessingState('confirmed');
      setStatusMessage(`Payment settled in ${effectiveToken}! Merchant dashboard synchronized.`);
      return;
    }

    if (paymentLink) {
      const linkRes = await weyvoraStorage.addPaymentLinkTransactionAsync(
        {
          invoiceId: paymentLink.id,
          customerName: 'Anonymous Customer',
          amount: payableAmount,
          tokenSymbol: effectiveToken,
          tokenAddress: canonicalTokenAddress,
          payerAddress: payerAddr,
          recipientAddress,
          chainId: invoiceChainId,
          transactionHash: mockHash,
          status: 'confirmed',
          mode: 'demo',
          confirmedAt: new Date().toISOString(),
          blockNumber: 6830192,
          refundedAmount: 0,
        },
        'demo'
      );

      if (!linkRes.ok) {
        setProcessingState('failed');
        setStatusMessage(linkRes.error || 'Failed to record payment link settlement.');
        return;
      }

      setConfirmedTxHash(mockHash);
      setProcessingState('confirmed');
      setStatusMessage(`Payment settled in ${effectiveToken}! Merchant dashboard synchronized.`);
    }
  };

  // Handle Real Multi-Network On-Chain Wallet Payment
  const handleExecuteBlockchainPayment = async () => {
    if (payableAmount <= 0) {
      setProcessingState('failed');
      setStatusMessage('Please enter a valid payment amount.');
      return;
    }

    if (!invoiceNetwork) {
      setProcessingState('failed');
      setStatusMessage(`Unsupported blockchain network (Chain ID ${invoiceChainId}).`);
      return;
    }

    if (!recipientValidation.valid) {
      setProcessingState('failed');
      setStatusMessage(
        `${recipientValidation.error} Please ask the merchant to update their vault address in Business Settings before paying.`
      );
      return;
    }

    if (!tokenValidation.valid) {
      setProcessingState('failed');
      setStatusMessage(tokenValidation.error);
      return;
    }

    const validatedRecipient = recipientValidation.address;
    const validatedTokenAddress = tokenValidation.address;

    let activeWallet = weyvoraWallet.getState();
    if (!activeWallet.isConnected) {
      activeWallet = await weyvoraWallet.connect();
      if (!activeWallet.isConnected) {
        setProcessingState('failed');
        setStatusMessage(
          activeWallet.error || 'MetaMask connection is required to complete this payment.'
        );
        return;
      }
    }

    if (activeWallet.chainId !== invoiceChainId) {
      const switched = await weyvoraWallet.switchNetwork(invoiceChainId);
      if (!switched) {
        setProcessingState('failed');
        setStatusMessage(
          `Please switch your wallet to ${invoiceNetwork.name} (Chain ID ${invoiceChainId}) to continue.`
        );
        return;
      }
      activeWallet = weyvoraWallet.getState();
    }

    if (isSelectedTokenShortfall && selectedTokenBalanceEntry) {
      const shortfallText = selectedTokenRequiredUnits.shortfallFormatted || 'unknown';
      setProcessingState('failed');
      setStatusMessage(
        `Insufficient ${effectiveToken} balance on contract ${validatedTokenAddress}. Required ${payableAmount} ${effectiveToken}, available ${selectedTokenBalanceEntry.formattedBalance}, shortfall ${shortfallText}.`
      );
      return;
    }

    setProcessingState('submitting');
    setStatusMessage(
      `Awaiting MetaMask signature to send ${payableAmount} ${effectiveToken} on ${invoiceNetwork.shortName}...`
    );

    const result = await weyvoraWallet.submitSepoliaPayment(
      validatedRecipient,
      payableAmount.toString(),
      validatedTokenAddress,
      effectiveTokenDecimals,
      invoiceChainId
    );

    if (!result.success || !result.txHash) {
      setProcessingState('failed');
      setStatusMessage(result.error || 'Transaction rejected or failed.');
      return;
    }

    setProcessingState('verifying');
    setStatusMessage(
      `Tx submitted (${truncateHash(result.txHash)}). Verifying ${effectiveToken} transfer on ${invoiceNetwork.name}...`
    );

    const clientVerification = await weyvoraVerification.verifyPayment({
      transactionHash: result.txHash,
      expectedRecipient: validatedRecipient,
      expectedAmount: payableAmount,
      expectedTokenAddress: validatedTokenAddress,
      expectedChainId: invoiceChainId,
      expectedDecimals: effectiveTokenDecimals,
      mode: 'blockchain',
    });

    if (!clientVerification.verified) {
      setProcessingState('failed');
      setStatusMessage(
        clientVerification.reason ||
          'Blockchain verification failed. Invoice status was not modified.'
      );
      return;
    }

    const payerAddress =
      activeWallet.address || '0x0000000000000000000000000000000000000000';

    if (invoice) {
      // Backend independently verifies receipt, chain ID, recipient, exact token contract, amount, and duplicate status
      const settleRes = await weyvoraStorage.settleInvoicePaymentAsync(invoice.id, {
        transactionHash: result.txHash,
        payerAddress,
        executionMode: 'blockchain',
        selectedTokenId: selectedAcceptedToken.id,
        selectedTokenAddress: validatedTokenAddress,
      });

      if (!settleRes.ok || !settleRes.invoice) {
        setProcessingState('failed');
        setStatusMessage(
          settleRes.error ||
            'Backend verification rejected the settlement. Invoice status was not updated.'
        );
        return;
      }

      setInvoice(settleRes.invoice);
      setConfirmedTxHash(result.txHash);
      setProcessingState('confirmed');
      setStatusMessage(
        `On-chain ${effectiveToken} payment verified on ${invoiceNetwork.shortName} and synchronized with the merchant dashboard!`
      );
      return;
    }

    if (paymentLink) {
      const targetBucketMode = resolvedMode === 'sepolia' ? 'sepolia' : 'demo';
      const linkRes = await weyvoraStorage.addPaymentLinkTransactionAsync(
        {
          invoiceId: paymentLink.id,
          customerName: 'Web3 Payer',
          amount: payableAmount,
          tokenSymbol: effectiveToken,
          tokenAddress: validatedTokenAddress,
          payerAddress,
          recipientAddress: validatedRecipient,
          chainId: invoiceChainId,
          transactionHash: result.txHash,
          status: 'confirmed',
          mode: 'blockchain',
          confirmedAt: clientVerification.timestamp,
          blockNumber: clientVerification.blockNumber,
          refundedAmount: 0,
        },
        targetBucketMode
      );

      if (!linkRes.ok) {
        setProcessingState('failed');
        setStatusMessage(linkRes.error || 'Backend verification rejected payment link transaction.');
        return;
      }

      setConfirmedTxHash(result.txHash);
      setProcessingState('confirmed');
      setStatusMessage(
        `On-chain ${effectiveToken} payment verified on ${invoiceNetwork.shortName} and synchronized with the merchant dashboard!`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#06110C] text-neutral-100 flex flex-col justify-between relative overflow-hidden text-left">
      {/* Top Bar for Checkout */}
      <header className="border-b border-[#171717] bg-[#06110C]/90 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <button
          onClick={onBackToApp}
          className="flex items-center gap-2 text-xs font-mono text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Return to Dashboard</span>
        </button>

        <WeyvoraLogo size="sm" />

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171717] text-neutral-400 border border-[#171717]">
            {isLiveSepoliaInvoice
              ? `${invoiceNetwork?.shortName.toUpperCase() || `CHAIN ${invoiceChainId}`} CHECKOUT`
              : 'SECURE CHECKOUT'}
          </span>
        </div>
      </header>

      {/* Main Centered Checkout Terminal */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        {isLoading ? (
          <div className="w-full max-w-xl bg-[#171717] border border-[#171717] rounded-2xl p-10 text-center space-y-3 shadow-2xl">
            <RefreshCw size={24} className="animate-spin text-[#A31C18] mx-auto" />
            <p className="text-sm font-semibold text-neutral-100">Loading Payment Record</p>
            <p className="text-xs font-mono text-neutral-400">
              Retrieving invoice details from shared merchant ledger for{' '}
              {invoiceId || paymentLinkId}...
            </p>
          </div>
        ) : lookupErrorState ? (
          <div className="w-full max-w-xl bg-[#171717] border border-[#A31C18]/40 rounded-2xl p-8 text-center space-y-4 shadow-2xl">
            <AlertTriangle size={34} className="text-[#A31C18] mx-auto" />
            <h1 className="text-xl font-bold text-neutral-100">
              {lookupErrorState.type === 'backend_unavailable'
                ? 'Shared Merchant Ledger Unavailable'
                : 'Payment Record Not Found'}
            </h1>
            <p className="text-xs text-neutral-400 leading-relaxed">
              {lookupErrorState.type === 'backend_unavailable' ? (
                lookupErrorState.message
              ) : (
                <>
                  No active invoice or payment link matching{' '}
                  <span className="font-mono text-neutral-200">{invoiceId || paymentLinkId}</span>{' '}
                  was found in the shared merchant ledger. Verify the payment URL with the
                  merchant.
                </>
              )}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => void loadCheckoutTarget(true)}
                className="px-4 py-2.5 rounded bg-[#171717] border border-[#A31C18]/50 hover:bg-[#06110C] text-xs font-mono text-neutral-100 cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                <span>Retry Lookup</span>
              </button>
              <button
                onClick={onBackToApp}
                className="px-5 py-2.5 rounded bg-[#06110C] border border-[#171717] hover:border-[#A31C18]/60 text-xs font-mono text-neutral-200 cursor-pointer"
              >
                Return to WEYVORA
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-xl bg-[#171717] border border-[#171717] rounded-2xl shadow-2xl overflow-hidden relative">
            {/* Subtle atmospheric glow behind payment box */}
            <div
              className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full pointer-events-none opacity-20"
              style={{
                background: 'radial-gradient(circle, #A31C18 0%, transparent 70%)',
              }}
            />

            {/* Top Banner: Merchant & Customer Identification */}
            <div className="p-6 sm:p-8 border-b border-[#06110C] bg-[#171717] relative z-10 space-y-5">
              {/* Shareable Payment URL Strip */}
              {shareableUrl && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#06110C] border border-[#171717] text-[11px] font-mono">
                  <span className="text-neutral-400 truncate">{shareableUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(shareableUrl);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                    className="text-neutral-300 hover:text-neutral-100 flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Merchant Block */}
                <div className="p-3.5 rounded-lg bg-[#06110C] border border-[#171717]">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 flex items-center gap-1.5 mb-1">
                    <Building2 size={11} className="text-[#A31C18]" />
                    <span>MERCHANT</span>
                  </span>
                  <h1 className="text-base font-bold text-neutral-100 tracking-tight">
                    {displayMerchantName}
                  </h1>
                  <p className="text-[11px] text-neutral-400 font-mono truncate">
                    {merchantProfile.email}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(recipientAddress);
                      setCopiedVault(true);
                      setTimeout(() => setCopiedVault(false), 2000);
                    }}
                    className="mt-1.5 text-[11px] text-neutral-400 hover:text-neutral-200 font-mono flex items-center gap-1 cursor-pointer"
                    title={recipientAddress}
                  >
                    <span>Vault: {truncateHash(recipientAddress)}</span>
                    {copiedVault ? <Check size={10} /> : <Copy size={10} />}
                  </button>
                </div>

                {/* Customer & Reference Block */}
                <div className="p-3.5 rounded-lg bg-[#06110C] border border-[#171717]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
                      <User size={11} className="text-[#A31C18]" />
                      <span>{invoice ? 'BILLED TO' : 'PAYMENT LINK'}</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-neutral-200">
                      {invoice ? invoice.id : paymentLink?.id}
                    </span>
                  </div>
                  {invoice ? (
                    <>
                      <p className="text-base font-bold text-neutral-100 tracking-tight">
                        {invoice.customerName}
                      </p>
                      <p className="text-[11px] text-neutral-400 font-mono truncate">
                        {invoice.customerEmail}
                      </p>
                      <p className="mt-1.5 text-[11px] text-neutral-400 font-mono flex items-center gap-1">
                        <Clock size={11} className="text-[#A31C18]" />
                        <span>Due Date: {invoice.dueDate}</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-base font-bold text-neutral-100 tracking-tight">
                        {paymentLink?.title}
                      </p>
                      <p className="mt-1.5 text-[11px] text-neutral-400 font-mono flex items-center gap-1">
                        <Clock size={11} className="text-[#A31C18]" />
                        <span>Due Date: Pay on demand</span>
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Prominent Amount Due & Locked Stablecoin Currency */}
              <div className="pt-4 border-t border-[#06110C] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-neutral-400">Total Amount Due</span>
                  {paymentLink?.allowCustomAmount && !invoice ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        step="any"
                        min="1"
                        placeholder="Enter amount"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        className="bg-[#06110C] border border-[#171717] rounded px-3 py-1.5 text-lg font-bold font-mono text-neutral-100 w-44 focus:outline-none focus:border-[#A31C18]"
                      />
                      <span className="text-sm font-bold font-mono text-neutral-300">
                        {effectiveToken}
                      </span>
                    </div>
                  ) : (
                    <div className="text-3xl sm:text-4xl font-extrabold font-mono text-neutral-100 tracking-tight mt-1 tabular-nums">
                      {payableAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 6,
                      })}
                      <span className="text-lg sm:text-xl font-bold text-neutral-300 ml-2">
                        {effectiveToken}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#06110C] border border-[#171717] text-[11px] font-mono text-neutral-200">
                    <Lock size={11} className="text-[#A31C18]" />
                    <span>
                      {invoiceNetwork?.shortName || `Chain ${invoiceChainId}`} · {effectiveToken}
                    </span>
                  </span>
                  <p className="text-[10px] font-mono text-neutral-500 mt-1">
                    {isEffectiveNative
                      ? `Native ${invoiceNetwork?.nativeCurrency.symbol || 'ETH'}`
                      : `${selectedAcceptedToken.displayName} · ${truncateHash(canonicalTokenAddress)}`}
                  </p>
                </div>
              </div>

              {/* Description & Line Items */}
              <div className="p-3.5 rounded-lg bg-[#06110C] border border-[#171717] text-xs text-neutral-300 space-y-2.5">
                <div>
                  <span className="font-semibold text-neutral-200 block mb-0.5">Description</span>
                  <p className="text-neutral-300 leading-relaxed">
                    {invoice?.description || paymentLink?.description}
                  </p>
                </div>

                {invoice && invoice.lineItems && invoice.lineItems.length > 0 && (
                  <div className="pt-2 border-t border-[#171717] space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block">
                      Itemized Breakdown
                    </span>
                    {invoice.lineItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-[11px] text-neutral-300"
                      >
                        <span className="truncate pr-3">
                          {item.description} × {item.quantity}
                        </span>
                        <span className="font-mono text-neutral-200 shrink-0">
                          {item.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                          {effectiveToken}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {invoice?.notes && (
                  <p className="pt-2 border-t border-[#171717] text-[11px] text-neutral-400">
                    Note: {invoice.notes}
                  </p>
                )}
              </div>
            </div>

            {/* Execution Section */}
            <div className="p-6 sm:p-8 space-y-6 relative z-10">
              {isInvoicePaid || processingState === 'confirmed' ? (
                /* Success / Settled Receipt View */
                <div className="p-6 rounded-xl bg-[#06110C] border border-[#171717] space-y-4 text-center">
                  <div className="w-14 h-14 rounded-full bg-[#171717] border border-[#171717] flex items-center justify-center text-neutral-100 mx-auto">
                    <CheckCircle2 size={32} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-neutral-100">
                      Payment Successfully Settled
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1">
                      {invoice
                        ? `Invoice ${invoice.id} (${payableAmount} ${effectiveToken}) has been verified and marked Paid.`
                        : `Payment of ${payableAmount} ${effectiveToken} recorded in merchant ledger.`}
                    </p>
                  </div>

                  {confirmedTxHash && (
                    <div className="p-3 rounded bg-[#171717] border border-[#171717] text-left text-xs font-mono space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-neutral-400">Transaction Hash</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(confirmedTxHash);
                            setCopiedHash(true);
                            setTimeout(() => setCopiedHash(false), 2000);
                          }}
                          className="text-neutral-300 hover:text-neutral-100 flex items-center gap-1 text-[11px] cursor-pointer"
                        >
                          <Copy size={11} />
                          <span>{copiedHash ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <p className="text-neutral-200 truncate">{confirmedTxHash}</p>
                      {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && invoiceNetwork && (
                        <a
                          href={`${invoiceNetwork.explorerUrl}/tx/${confirmedTxHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#A31C18] hover:underline text-[11px] pt-1"
                        >
                          <span>View on {invoiceNetwork.shortName} Explorer</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      onClick={onBackToApp}
                      className="px-6 py-2.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                    >
                      View in Merchant Workspace
                    </button>
                  </div>
                </div>
              ) : isInvoiceCancelled ? (
                <div className="p-6 rounded-xl bg-[#06110C] border border-[#A31C18]/40 space-y-3 text-center">
                  <AlertTriangle size={32} className="text-[#A31C18] mx-auto" />
                  <h3 className="text-base font-bold text-neutral-100">Invoice Cancelled</h3>
                  <p className="text-xs text-neutral-400">
                    This invoice was cancelled by the merchant and can no longer be paid.
                  </p>
                </div>
              ) : isLinkDisabled ? (
                /* Disabled Payment Link View */
                <div className="p-6 rounded-xl bg-[#06110C] border border-[#A31C18]/40 space-y-3 text-center">
                  <AlertTriangle size={32} className="text-[#A31C18] mx-auto" />
                  <h3 className="text-base font-bold text-neutral-100">Payment Link Inactive</h3>
                  <p className="text-xs text-neutral-400">
                    This payment link has been deactivated by the merchant and cannot accept
                    settlements.
                  </p>
                  <button
                    onClick={onBackToApp}
                    className="mt-2 px-4 py-2 rounded bg-[#171717] text-xs text-neutral-300 hover:text-neutral-100 border border-[#171717]"
                  >
                    Return to Dashboard
                  </button>
                </div>
              ) : (
                /* Active Payment Form */
                <div className="space-y-6">
                  {/* Execution Mode: Sepolia invoices lock strictly to MetaMask Web3 */}
                  {isLiveSepoliaInvoice ? (
                    <div className="p-3 rounded-lg bg-[#06110C] border border-[#A31C18]/40 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#A31C18]" />
                        <span className="text-xs font-semibold text-neutral-100">
                          MetaMask Web3 Checkout ({invoiceNetworkName})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                        CHAIN {invoiceChainId}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                          Select Execution Mode
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400">
                          {paymentMode === 'demo' ? 'SIMULATION' : 'ETHEREUM SEPOLIA'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 p-1 bg-[#06110C] rounded-lg border border-[#171717]">
                        <button
                          type="button"
                          onClick={() => setPaymentMode('demo')}
                          className={`py-2 px-3 text-xs font-medium rounded transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMode === 'demo'
                              ? 'bg-[#171717] text-neutral-100 border border-[#171717] shadow-sm'
                              : 'text-neutral-400 hover:text-neutral-200'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-300" />
                          <span>Demo Simulator (Fast)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMode('blockchain')}
                          className={`py-2 px-3 text-xs font-medium rounded transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMode === 'blockchain'
                              ? 'bg-[#171717] text-neutral-100 border border-[#A31C18]/50 shadow-sm'
                              : 'text-neutral-400 hover:text-neutral-200'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#A31C18]" />
                          <span>MetaMask Web3 (Sepolia)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Settlement Token Summary (Locked for invoices to preserve original invoice currency) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                        Settlement Currency
                      </label>
                      {invoice && (
                        <span className="text-[10px] font-mono text-neutral-400 flex items-center gap-1">
                          <Lock size={10} className="text-[#A31C18]" />
                          <span>Locked to Invoice ({invoice.tokenSymbol})</span>
                        </span>
                      )}
                    </div>

                    {invoice || paymentLink ? (
                      <div className="space-y-2.5">
                        <div className="p-3 rounded-lg bg-[#06110C] border border-[#A31C18]/60 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold font-mono text-neutral-100">
                              {selectedAcceptedToken.displayName}
                            </p>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171717] text-neutral-200 border border-[#2a2a2a] shrink-0">
                              {VERIFICATION_LABELS[selectedAcceptedToken.verificationStatus]}
                            </span>
                          </div>
                          <p className="text-[10px] font-mono text-neutral-400 break-all">
                            {isEffectiveNative
                              ? `Native ${invoiceNetwork?.nativeCurrency.symbol || 'ETH'} · ${effectiveTokenDecimals} decimals · ${invoiceNetworkName}`
                              : `Contract: ${canonicalTokenAddress} · ${effectiveTokenDecimals} decimals`}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-neutral-500 pt-0.5">
                            <span>
                              Network: {invoiceNetworkName} (ID {invoiceChainId})
                            </span>
                            {selectedAcceptedToken.id !== primaryToken.id && (
                              <button
                                type="button"
                                onClick={() => setActivePaymentTokenId(null)}
                                className="text-[#A31C18] hover:underline cursor-pointer"
                              >
                                Revert to {primaryToken.displayName}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Accepted Alternative Token Selector (only tokens explicitly allowed by this invoice) */}
                        {invoice && acceptedTokenIdList.length > 1 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                              Merchant Also Accepts on This Invoice
                            </p>
                            <div className="grid grid-cols-1 gap-1.5">
                              {acceptedTokenIdList.map((tokenId) => {
                                const altToken = findRegistryTokenById(
                                  tokenId,
                                  merchantCustomTokens
                                );
                                if (!altToken) return null;
                                const isSelected =
                                  selectedAcceptedToken.id.toLowerCase() ===
                                  altToken.id.toLowerCase();
                                const balEntry = detectedBalances.find(
                                  (b) =>
                                    b.token.chainId === altToken.chainId &&
                                    b.token.contractAddress.toLowerCase() ===
                                      altToken.contractAddress.toLowerCase()
                                );
                                return (
                                  <button
                                    key={altToken.id}
                                    type="button"
                                    onClick={() =>
                                      setActivePaymentTokenId(
                                        altToken.id === primaryToken.id ? null : altToken.id
                                      )
                                    }
                                    className={`p-2 rounded border text-left text-[11px] font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#06110C] border-[#A31C18] text-neutral-100'
                                        : 'bg-[#06110C]/50 border-[#171717] text-neutral-300 hover:border-neutral-600'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold">
                                        {altToken.displayName}
                                      </p>
                                      <p className="text-[10px] text-neutral-500 truncate">
                                        {altToken.tokenType === 'native'
                                          ? 'Native'
                                          : truncateHash(altToken.contractAddress)}{' '}
                                        · {altToken.decimals} dec
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      {balEntry ? (
                                        <span className="text-[10px] text-neutral-300 block">
                                          Bal: {balEntry.formattedBalance}
                                        </span>
                                      ) : null}
                                      <span className="text-[9px] text-neutral-500">
                                        {isSelected ? 'SELECTED' : 'SELECT'}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {SUPPORTED_TOKENS.map((token) => (
                          <button
                            key={token.symbol}
                            type="button"
                            onClick={() => setSelectedToken(token.symbol)}
                            className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                              effectiveToken === token.symbol
                                ? 'bg-[#06110C] border-[#A31C18] text-neutral-100'
                                : 'bg-[#06110C]/50 border-[#171717] text-neutral-400 hover:text-neutral-200'
                            }`}
                          >
                            <p className="text-xs font-bold font-mono">{token.symbol}</p>
                            <span className="text-[10px] text-neutral-500 block">
                              {token.isNative ? 'Native' : 'ERC-20'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Web3 Wallet State & Real On-Chain Token Detection */}
                  {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && (
                    <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-neutral-400">WALLET STATUS</span>
                        <div className="flex items-center gap-2">
                          {walletState.isConnected && (
                            <button
                              type="button"
                              onClick={() => void refreshWalletBalances()}
                              disabled={isDetectingBalances}
                              className="text-[10px] font-mono text-neutral-400 hover:text-neutral-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                size={10}
                                className={isDetectingBalances ? 'animate-spin' : ''}
                              />
                              <span>Refresh Balances</span>
                            </button>
                          )}
                          <span className="text-[10px] font-mono text-neutral-300">
                            {walletState.isConnected ? 'CONNECTED' : 'DISCONNECTED'}
                          </span>
                        </div>
                      </div>

                      {walletState.isConnected ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs font-mono gap-2">
                            <div className="min-w-0">
                              <p className="text-neutral-200 truncate">
                                {truncateHash(walletState.address || '')}
                              </p>
                              <p className="text-[10px] text-neutral-400">
                                Wallet Network:{' '}
                                {getNetworkByChainId(walletState.chainId)?.shortName ||
                                  (walletState.chainId
                                    ? `Chain ${walletState.chainId}`
                                    : 'Unknown')}{' '}
                                {walletState.chainId ? `(${walletState.chainId})` : ''} · Gas:{' '}
                                {walletState.balance} ETH
                              </p>
                            </div>
                          </div>

                          {/* Wrong Network Warning Banner */}
                          {isWrongNetwork && (
                            <div className="p-3 rounded-lg bg-[#171717] border border-[#A31C18]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <div className="flex items-start gap-2">
                                <AlertTriangle
                                  size={14}
                                  className="text-[#A31C18] shrink-0 mt-0.5"
                                />
                                <p className="text-neutral-200 text-[11px] leading-snug">
                                  MetaMask is connected to{' '}
                                  <span className="font-mono">
                                    {getNetworkByChainId(walletState.chainId)?.name ||
                                      `Chain ${walletState.chainId}`}
                                  </span>
                                  . Switch to <span className="font-mono">{invoiceNetworkName}</span>{' '}
                                  (ID {invoiceChainId}) to pay.
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={isSwitchingNetwork}
                                onClick={() => void handleSwitchToInvoiceNetwork()}
                                className="px-3 py-1.5 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-50 text-neutral-100 text-[10px] uppercase font-bold shrink-0 cursor-pointer"
                              >
                                {isSwitchingNetwork
                                  ? 'Switching...'
                                  : `Switch to ${invoiceNetwork?.shortName || `Chain ${invoiceChainId}`}`}
                              </button>
                            </div>
                          )}

                          {/* Same-Symbol Different-Contract Warning Banner */}
                          {matchResult.sameSymbolConflicts.length > 0 &&
                            !matchResult.hasSufficientPrimaryBalance && (
                              <div className="p-3 rounded-lg bg-[#171717] border border-amber-500/40 space-y-2 text-[11px]">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle
                                    size={14}
                                    className="text-amber-400 shrink-0 mt-0.5"
                                  />
                                  <div className="space-y-1 text-neutral-200">
                                    <p className="font-semibold text-amber-300">
                                      Different {primaryToken.symbol} Contract Detected in Wallet
                                    </p>
                                    {matchResult.sameSymbolConflicts.map((conflict) => {
                                      const isAcceptedAlt =
                                        matchResult.acceptedAlternativesWithBalance.some(
                                          (a) =>
                                            a.token.contractAddress.toLowerCase() ===
                                            conflict.token.contractAddress.toLowerCase()
                                        );
                                      return (
                                        <div
                                          key={conflict.token.id}
                                          className="space-y-1 text-neutral-300 leading-relaxed"
                                        >
                                          <p>
                                            Your wallet holds{' '}
                                            <span className="font-mono font-semibold text-neutral-100">
                                              {conflict.formattedBalance}{' '}
                                              {conflict.token.onChainSymbol || conflict.token.symbol}
                                            </span>{' '}
                                            on contract{' '}
                                            <span className="font-mono text-neutral-100">
                                              {truncateHash(conflict.token.contractAddress)}
                                            </span>{' '}
                                            ({conflict.token.displayName}), which is a separate
                                            contract from this invoice&apos;s requested{' '}
                                            <span className="font-mono text-neutral-100">
                                              {truncateHash(primaryToken.contractAddress)}
                                            </span>
                                            . Tokens from different contracts are not interchangeable.
                                          </p>
                                          {isAcceptedAlt && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setActivePaymentTokenId(conflict.token.id)
                                              }
                                              className="px-2.5 py-1 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 text-[10px] font-mono font-bold cursor-pointer"
                                            >
                                              Use Accepted {conflict.token.displayName} Instead
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}

                          {/* Real On-Chain Detected Wallet Token Balances */}
                          <div className="pt-2 border-t border-[#171717] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                                Detected Balances on {invoiceNetwork?.shortName || `Chain ${invoiceChainId}`}
                              </span>
                              {isDetectingBalances && (
                                <span className="text-[10px] font-mono text-neutral-500">
                                  Reading on-chain...
                                </span>
                              )}
                            </div>

                            {detectedBalances.length > 0 ? (
                              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                {detectedBalances.map((entry) => {
                                  const isPrimary =
                                    entry.token.contractAddress.toLowerCase() ===
                                    primaryToken.contractAddress.toLowerCase();
                                  const isAccepted = acceptedTokenIdList.some(
                                    (id) => id.toLowerCase() === entry.token.id.toLowerCase()
                                  );
                                  const isSelected =
                                    entry.token.contractAddress.toLowerCase() ===
                                    canonicalTokenAddress.toLowerCase();
                                  const isAltSufficient =
                                    !isPrimary &&
                                    matchResult.acceptedAlternativesWithBalance.some(
                                      (a) =>
                                        a.token.contractAddress.toLowerCase() ===
                                        entry.token.contractAddress.toLowerCase()
                                    );
                                  const statusLabel = entry.error
                                    ? 'RPC Error'
                                    : isPrimary
                                    ? matchResult.hasSufficientPrimaryBalance
                                      ? 'Sufficient'
                                      : 'Insufficient'
                                    : isAltSufficient
                                    ? 'Accepted Alt'
                                    : isAccepted
                                    ? 'Accepted'
                                    : 'Not Accepted';

                                  return (
                                    <div
                                      key={entry.token.id}
                                      className={`p-2 rounded border text-[10px] font-mono flex items-center justify-between gap-2 ${
                                        isSelected
                                          ? 'bg-[#171717] border-[#A31C18]/60'
                                          : 'bg-[#171717]/40 border-[#171717]'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <p className="text-neutral-200 truncate">
                                          {entry.token.displayName}
                                        </p>
                                        <p className="text-neutral-500 truncate">
                                          {entry.token.tokenType === 'native'
                                            ? 'Native'
                                            : truncateHash(entry.token.contractAddress)}{' '}
                                          · {VERIFICATION_LABELS[entry.token.verificationStatus]}
                                        </p>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <p className="text-neutral-100 font-semibold">
                                          {entry.formattedBalance}{' '}
                                          {entry.token.onChainSymbol || entry.token.symbol}
                                        </p>
                                        <span
                                          className={`text-[9px] ${
                                            statusLabel === 'Sufficient' ||
                                            statusLabel === 'Accepted Alt'
                                              ? 'text-emerald-400'
                                              : statusLabel === 'Insufficient' ||
                                                statusLabel === 'RPC Error'
                                              ? 'text-[#A31C18]'
                                              : 'text-neutral-500'
                                          }`}
                                        >
                                          {statusLabel}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : !isDetectingBalances ? (
                              <p className="text-[10px] font-mono text-neutral-500 flex items-center gap-1.5">
                                <Info size={11} />
                                <span>No supported token balance data loaded yet.</span>
                              </p>
                            ) : null}
                          </div>

                          {/* Exact Shortfall Warning for Selected Payment Token */}
                          {isSelectedTokenShortfall && selectedTokenBalanceEntry && (
                            <div className="p-2.5 rounded bg-[#171717] border border-[#A31C18]/50 text-[11px] font-mono text-neutral-200 leading-relaxed">
                              Insufficient {effectiveToken} on{' '}
                              {isEffectiveNative
                                ? invoiceNetworkName
                                : truncateHash(canonicalTokenAddress)}
                              . Required:{' '}
                              <span className="text-neutral-100 font-bold">
                                {payableAmount} {effectiveToken}
                              </span>{' '}
                              · Available:{' '}
                              <span className="text-neutral-100 font-bold">
                                {selectedTokenBalanceEntry.formattedBalance}
                              </span>
                              {selectedTokenRequiredUnits.shortfallFormatted
                                ? ` · Shortfall: ${selectedTokenRequiredUnits.shortfallFormatted}`
                                : ''}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void weyvoraWallet.connect()}
                          className="w-full py-2.5 rounded bg-[#171717] hover:bg-[#171717]/80 border border-[#171717] text-xs font-semibold text-neutral-200 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Wallet size={14} className="text-[#A31C18]" />
                          <span>Connect MetaMask Wallet</span>
                        </button>
                      )}

                      {walletState.error && (
                        <p className="text-xs text-[#A31C18]">{walletState.error}</p>
                      )}
                    </div>
                  )}

                  {/* Address validation warning if invoice/merchant vault address is invalid */}
                  {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && checkoutAddressError && (
                    <div className="p-3.5 rounded-lg bg-[#06110C] border border-[#A31C18]/50 flex items-start gap-2.5 text-xs">
                      <AlertTriangle size={16} className="text-[#A31C18] shrink-0 mt-0.5" />
                      <div className="space-y-1 text-left">
                        <p className="font-semibold text-neutral-100">Invalid Payment Address Configuration</p>
                        <p className="text-neutral-300 font-mono leading-relaxed break-all">
                          {checkoutAddressError}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Status or Progress Feedback */}
                  {processingState !== 'idle' && (
                    <div className="p-3.5 rounded-lg bg-[#06110C] border border-[#171717] flex items-center gap-3 text-xs">
                      {processingState === 'submitting' || processingState === 'verifying' ? (
                        <RefreshCw size={16} className="animate-spin text-[#A31C18] shrink-0" />
                      ) : processingState === 'failed' ? (
                        <AlertTriangle size={16} className="text-[#A31C18] shrink-0" />
                      ) : null}
                      <span className="text-neutral-300 font-mono leading-relaxed">
                        {statusMessage}
                      </span>
                    </div>
                  )}

                  {/* Main Action Submit Button */}
                  <button
                    type="button"
                    onClick={
                      paymentMode === 'demo' && !isLiveSepoliaInvoice
                        ? handleExecuteDemoPayment
                        : handleExecuteBlockchainPayment
                    }
                    disabled={
                      processingState === 'submitting' ||
                      processingState === 'verifying' ||
                      ((paymentMode === 'blockchain' || isLiveSepoliaInvoice) &&
                        (Boolean(checkoutAddressError) || isSelectedTokenShortfall))
                    }
                    className="w-full py-4 text-xs font-bold uppercase tracking-wider text-neutral-100 bg-[#A31C18] hover:bg-[#A31C18]/90 disabled:opacity-50 rounded-lg transition-all flex items-center justify-center gap-2 shadow-xl cursor-pointer"
                    style={{
                      boxShadow: '0 8px 24px -4px rgba(163, 28, 24, 0.45)',
                    }}
                  >
                    {processingState === 'submitting' || processingState === 'verifying' ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        <span>
                          {processingState === 'verifying'
                            ? 'Verifying Blockchain Receipt...'
                            : 'Processing Settlement...'}
                        </span>
                      </>
                    ) : paymentMode === 'demo' && !isLiveSepoliaInvoice ? (
                      <>
                        <span>
                          Authorize Simulated Payment ({payableAmount} {effectiveToken})
                        </span>
                        <ArrowRight size={14} />
                      </>
                    ) : (
                      <>
                        <Wallet size={14} />
                        <span>
                          Pay with MetaMask ({payableAmount} {effectiveToken})
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Checkout Footer Details */}
            <div className="p-4 bg-[#06110C] border-t border-[#171717] flex items-center justify-between text-[11px] text-neutral-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[#A31C18]" />
                <span>Verified non-custodial settlement</span>
              </span>
              <span className="font-mono">WEYVORA v1.0.4</span>
            </div>
          </div>
        )}
      </main>

      {/* Global Bottom Security Note */}
      <footer className="py-4 border-t border-[#171717] text-center text-xs text-neutral-500 font-mono">
        WEYVORA Enterprise Infrastructure · Multi-Stablecoin &amp; Network-Aware Checkout
      </footer>
    </div>
  );
};
