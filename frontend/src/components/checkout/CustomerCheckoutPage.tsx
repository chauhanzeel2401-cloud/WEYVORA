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
    <div className="min-h-screen weyvora-backdrop text-[#F3F8FA] flex flex-col justify-between relative overflow-hidden text-left">
      {/* Ambient atmospheric glass glows */}
      <div
        className="pointer-events-none fixed -top-32 -left-24 w-[28rem] h-[28rem] rounded-full opacity-25 blur-3xl weyvora-orb-drift"
        style={{ background: 'radial-gradient(circle, #1686A8 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none fixed bottom-[-8rem] -right-24 w-[28rem] h-[28rem] rounded-full opacity-22 blur-3xl weyvora-orb-drift"
        style={{ background: 'radial-gradient(circle, #8B5A3C 0%, transparent 70%)' }}
      />

      {/* Top Bar for Checkout */}
      <header className="border-b border-white/12 glass-nav px-6 py-4 flex items-center justify-between relative z-20">
        <button
          onClick={onBackToApp}
          className="flex items-center gap-2 text-xs font-mono text-[#CDE0E8]/75 hover:text-[#F3F8FA] transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} className="text-[#1686A8]" />
          <span>Return to Dashboard</span>
        </button>

        <WeyvoraLogo size="sm" />

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2.5 py-1 rounded-md glass-tint-teal text-[#F3F8FA]">
            {isLiveSepoliaInvoice
              ? `${invoiceNetwork?.shortName.toUpperCase() || `CHAIN ${invoiceChainId}`} CHECKOUT`
              : 'SECURE CHECKOUT'}
          </span>
        </div>
      </header>

      {/* Main Centered Checkout Terminal */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 relative z-10">
        {isLoading ? (
          <div className="w-full max-w-xl glass-modal rounded-2xl p-10 text-center space-y-3">
            <RefreshCw size={24} className="animate-spin text-[#1686A8] mx-auto" />
            <p className="text-sm font-semibold text-[#F3F8FA]">Loading Payment Record</p>
            <p className="text-xs font-mono text-[#CDE0E8]/65">
              Retrieving invoice details from shared merchant ledger for{' '}
              {invoiceId || paymentLinkId}...
            </p>
          </div>
        ) : lookupErrorState ? (
          <div className="w-full max-w-xl glass-modal border-crimson-subtle rounded-2xl p-8 text-center space-y-4">
            <AlertTriangle size={34} className="text-[#D71927] mx-auto" />
            <h1 className="text-xl font-bold text-[#F3F8FA]">
              {lookupErrorState.type === 'backend_unavailable'
                ? 'Shared Merchant Ledger Unavailable'
                : 'Payment Record Not Found'}
            </h1>
            <p className="text-xs text-[#CDE0E8]/75 leading-relaxed">
              {lookupErrorState.type === 'backend_unavailable' ? (
                lookupErrorState.message
              ) : (
                <>
                  No active invoice or payment link matching{' '}
                  <span className="font-mono text-[#F3F8FA]">{invoiceId || paymentLinkId}</span>{' '}
                  was found in the shared merchant ledger. Verify the payment URL with the
                  merchant.
                </>
              )}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => void loadCheckoutTarget(true)}
                className="px-4 py-2.5 rounded-lg glass-btn-primary text-xs font-mono cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                <span>Retry Lookup</span>
              </button>
              <button
                onClick={onBackToApp}
                className="px-5 py-2.5 rounded-lg glass-btn-ghost text-xs font-mono cursor-pointer"
              >
                Return to WEYVORA
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-xl glass-modal rounded-2xl overflow-hidden relative">
            {/* Tri-color brand specular top edge */}
            <div
              className="h-[2px] w-full relative z-20"
              style={{
                background:
                  'linear-gradient(90deg, #1686A8 0%, #8B5A3C 52%, #D71927 100%)',
              }}
            />

            {/* Subtle atmospheric glow behind payment box */}
            <div
              className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full pointer-events-none opacity-22"
              style={{
                background: 'radial-gradient(circle, #1686A8 0%, transparent 70%)',
              }}
            />
            <div
              className="absolute -bottom-32 right-[-4rem] w-72 h-72 rounded-full pointer-events-none opacity-18"
              style={{
                background: 'radial-gradient(circle, #8B5A3C 0%, transparent 70%)',
              }}
            />

            {/* Top Banner: Merchant & Customer Identification */}
            <div className="p-6 sm:p-8 border-b border-white/10 bg-white/[0.02] relative z-10 space-y-5">
              {/* Shareable Payment URL Strip */}
              {shareableUrl && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg glass-inset text-[11px] font-mono">
                  <span className="text-[#CDE0E8]/70 truncate">{shareableUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(shareableUrl);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                    className="text-[#1686A8] hover:text-[#F3F8FA] flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedUrl ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Merchant Block */}
                <div className="p-3.5 rounded-xl glass-inset">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#CDE0E8]/60 flex items-center gap-1.5 mb-1">
                    <Building2 size={11} className="text-[#1686A8]" />
                    <span>MERCHANT</span>
                  </span>
                  <h1 className="text-base font-bold text-[#F3F8FA] tracking-tight">
                    {displayMerchantName}
                  </h1>
                  <p className="text-[11px] text-[#CDE0E8]/65 font-mono truncate">
                    {merchantProfile.email}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(recipientAddress);
                      setCopiedVault(true);
                      setTimeout(() => setCopiedVault(false), 2000);
                    }}
                    className="mt-1.5 text-[11px] text-[#CDE0E8]/70 hover:text-[#1686A8] font-mono flex items-center gap-1 cursor-pointer transition-colors"
                    title={recipientAddress}
                  >
                    <span>Vault: {truncateHash(recipientAddress)}</span>
                    {copiedVault ? <Check size={10} /> : <Copy size={10} />}
                  </button>
                </div>

                {/* Customer & Reference Block */}
                <div className="p-3.5 rounded-xl glass-inset">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#CDE0E8]/60 flex items-center gap-1.5">
                      <User size={11} className="text-[#8B5A3C]" />
                      <span>{invoice ? 'BILLED TO' : 'PAYMENT LINK'}</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#1686A8]">
                      {invoice ? invoice.id : paymentLink?.id}
                    </span>
                  </div>
                  {invoice ? (
                    <>
                      <p className="text-base font-bold text-[#F3F8FA] tracking-tight">
                        {invoice.customerName}
                      </p>
                      <p className="text-[11px] text-[#CDE0E8]/65 font-mono truncate">
                        {invoice.customerEmail}
                      </p>
                      <p className="mt-1.5 text-[11px] text-[#CDE0E8]/65 font-mono flex items-center gap-1">
                        <Clock size={11} className="text-[#8B5A3C]" />
                        <span>Due Date: {invoice.dueDate}</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-base font-bold text-[#F3F8FA] tracking-tight">
                        {paymentLink?.title}
                      </p>
                      <p className="mt-1.5 text-[11px] text-[#CDE0E8]/65 font-mono flex items-center gap-1">
                        <Clock size={11} className="text-[#8B5A3C]" />
                        <span>Due Date: Pay on demand</span>
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Prominent Amount Due & Locked Stablecoin Currency */}
              <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-[#CDE0E8]/70">Total Amount Due</span>
                  {paymentLink?.allowCustomAmount && !invoice ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        step="any"
                        min="1"
                        placeholder="Enter amount"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        className="glass-input rounded-lg px-3 py-1.5 text-lg font-bold font-mono w-44"
                      />
                      <span className="text-sm font-bold font-mono text-[#E8F1F5]">
                        {effectiveToken}
                      </span>
                    </div>
                  ) : (
                    <div className="text-3xl sm:text-4xl font-extrabold font-mono text-[#F3F8FA] tracking-tight mt-1 tabular-nums">
                      {payableAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 6,
                      })}
                      <span className="text-lg sm:text-xl font-bold text-[#1686A8] ml-2">
                        {effectiveToken}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md glass-tint-teal text-[11px] font-mono text-[#F3F8FA]">
                    <Lock size={11} className="text-[#1686A8]" />
                    <span>
                      {invoiceNetwork?.shortName || `Chain ${invoiceChainId}`} · {effectiveToken}
                    </span>
                  </span>
                  <p className="text-[10px] font-mono text-[#CDE0E8]/60 mt-1">
                    {isEffectiveNative
                      ? `Native ${invoiceNetwork?.nativeCurrency.symbol || 'ETH'}`
                      : `${selectedAcceptedToken.displayName} · ${truncateHash(canonicalTokenAddress)}`}
                  </p>
                </div>
              </div>

              {/* Description & Line Items */}
              <div className="p-3.5 rounded-xl glass-inset text-xs text-[#E8F1F5]/90 space-y-2.5">
                <div>
                  <span className="font-semibold text-[#F3F8FA] block mb-0.5">Description</span>
                  <p className="text-[#E8F1F5]/85 leading-relaxed">
                    {invoice?.description || paymentLink?.description}
                  </p>
                </div>

                {invoice && invoice.lineItems && invoice.lineItems.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#CDE0E8]/60 block">
                      Itemized Breakdown
                    </span>
                    {invoice.lineItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-[11px] text-[#E8F1F5]/85"
                      >
                        <span className="truncate pr-3">
                          {item.description} × {item.quantity}
                        </span>
                        <span className="font-mono text-[#F3F8FA] shrink-0">
                          {item.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                          {effectiveToken}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {invoice?.notes && (
                  <p className="pt-2 border-t border-white/10 text-[11px] text-[#CDE0E8]/65">
                    Note: {invoice.notes}
                  </p>
                )}
              </div>
            </div>

            {/* Execution Section */}
            <div className="p-6 sm:p-8 space-y-6 relative z-10">
              {isInvoicePaid || processingState === 'confirmed' ? (
                /* Success / Settled Receipt View */
                <div className="p-6 rounded-2xl glass-tint-teal space-y-4 text-center">
                  <div className="w-14 h-14 rounded-full bg-[#1686A8]/25 border border-[#1686A8]/55 flex items-center justify-center text-[#F3F8FA] mx-auto">
                    <CheckCircle2 size={32} className="text-[#1686A8]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#F3F8FA]">
                      Payment Successfully Settled
                    </h3>
                    <p className="text-xs text-[#E8F1F5]/80 mt-1">
                      {invoice
                        ? `Invoice ${invoice.id} (${payableAmount} ${effectiveToken}) has been verified and marked Paid.`
                        : `Payment of ${payableAmount} ${effectiveToken} recorded in merchant ledger.`}
                    </p>
                  </div>

                  {confirmedTxHash && (
                    <div className="p-3 rounded-xl glass-inset text-left text-xs font-mono space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[#CDE0E8]/65">Transaction Hash</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(confirmedTxHash);
                            setCopiedHash(true);
                            setTimeout(() => setCopiedHash(false), 2000);
                          }}
                          className="text-[#1686A8] hover:text-[#F3F8FA] flex items-center gap-1 text-[11px] cursor-pointer transition-colors"
                        >
                          <Copy size={11} />
                          <span>{copiedHash ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <p className="text-[#F3F8FA] truncate">{confirmedTxHash}</p>
                      {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && invoiceNetwork && (
                        <a
                          href={`${invoiceNetwork.explorerUrl}/tx/${confirmedTxHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1686A8] hover:underline text-[11px] pt-1"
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
                      className="px-6 py-2.5 rounded-lg glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      View in Merchant Workspace
                    </button>
                  </div>
                </div>
              ) : isInvoiceCancelled ? (
                <div className="p-6 rounded-2xl glass-tint-crimson space-y-3 text-center">
                  <AlertTriangle size={32} className="text-[#D71927] mx-auto" />
                  <h3 className="text-base font-bold text-[#F3F8FA]">Invoice Cancelled</h3>
                  <p className="text-xs text-[#E8F1F5]/80">
                    This invoice was cancelled by the merchant and can no longer be paid.
                  </p>
                </div>
              ) : isLinkDisabled ? (
                /* Disabled Payment Link View */
                <div className="p-6 rounded-2xl glass-tint-crimson space-y-3 text-center">
                  <AlertTriangle size={32} className="text-[#D71927] mx-auto" />
                  <h3 className="text-base font-bold text-[#F3F8FA]">Payment Link Inactive</h3>
                  <p className="text-xs text-[#E8F1F5]/80">
                    This payment link has been deactivated by the merchant and cannot accept
                    settlements.
                  </p>
                  <button
                    onClick={onBackToApp}
                    className="mt-2 px-4 py-2 rounded-lg glass-btn-ghost text-xs cursor-pointer"
                  >
                    Return to Dashboard
                  </button>
                </div>
              ) : (
                /* Active Payment Form */
                <div className="space-y-6">
                  {/* Execution Mode: Sepolia invoices lock strictly to MetaMask Web3 */}
                  {isLiveSepoliaInvoice ? (
                    <div className="p-3 rounded-xl glass-tint-teal flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#1686A8]" />
                        <span className="text-xs font-semibold text-[#F3F8FA]">
                          MetaMask Web3 Checkout ({invoiceNetworkName})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#E8F1F5]/80 shrink-0">
                        CHAIN {invoiceChainId}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#E8F1F5]">
                          Select Execution Mode
                        </span>
                        <span className="text-[10px] font-mono text-[#CDE0E8]/65">
                          {paymentMode === 'demo' ? 'SIMULATION' : 'ETHEREUM SEPOLIA'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 p-1 glass-inset rounded-xl">
                        <button
                          type="button"
                          onClick={() => setPaymentMode('demo')}
                          className={`py-2 px-3 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMode === 'demo'
                              ? 'glass-tint-cocoa text-[#F3F8FA]'
                              : 'text-[#CDE0E8]/65 hover:text-[#F3F8FA]'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#8B5A3C]" />
                          <span>Demo Simulator (Fast)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMode('blockchain')}
                          className={`py-2 px-3 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMode === 'blockchain'
                              ? 'glass-tint-teal text-[#F3F8FA]'
                              : 'text-[#CDE0E8]/65 hover:text-[#F3F8FA]'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1686A8]" />
                          <span>MetaMask Web3 (Sepolia)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Settlement Token Summary (Locked for invoices to preserve original invoice currency) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold uppercase tracking-wider text-[#E8F1F5]">
                        Settlement Currency
                      </label>
                      {invoice && (
                        <span className="text-[10px] font-mono text-[#CDE0E8]/70 flex items-center gap-1">
                          <Lock size={10} className="text-[#1686A8]" />
                          <span>Locked to Invoice ({invoice.tokenSymbol})</span>
                        </span>
                      )}
                    </div>

                    {invoice || paymentLink ? (
                      <div className="space-y-2.5">
                        <div className="p-3.5 rounded-xl glass-tint-teal space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold font-mono text-[#F3F8FA]">
                              {selectedAcceptedToken.displayName}
                            </p>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/10 text-[#F3F8FA] border border-white/15 shrink-0">
                              {VERIFICATION_LABELS[selectedAcceptedToken.verificationStatus]}
                            </span>
                          </div>
                          <p className="text-[10px] font-mono text-[#E8F1F5]/80 break-all">
                            {isEffectiveNative
                              ? `Native ${invoiceNetwork?.nativeCurrency.symbol || 'ETH'} · ${effectiveTokenDecimals} decimals · ${invoiceNetworkName}`
                              : `Contract: ${canonicalTokenAddress} · ${effectiveTokenDecimals} decimals`}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#CDE0E8]/70 pt-0.5">
                            <span>
                              Network: {invoiceNetworkName} (ID {invoiceChainId})
                            </span>
                            {selectedAcceptedToken.id !== primaryToken.id && (
                              <button
                                type="button"
                                onClick={() => setActivePaymentTokenId(null)}
                                className="text-[#F3F8FA] underline hover:text-[#1686A8] cursor-pointer transition-colors"
                              >
                                Revert to {primaryToken.displayName}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Accepted Alternative Token Selector (only tokens explicitly allowed by this invoice) */}
                        {invoice && acceptedTokenIdList.length > 1 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-mono uppercase tracking-wider text-[#CDE0E8]/65">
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
                                    className={`p-2.5 rounded-xl border text-left text-[11px] font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'glass-tint-teal text-[#F3F8FA]'
                                        : 'glass-inset text-[#E8F1F5] hover:border-[#1686A8]/45'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold">
                                        {altToken.displayName}
                                      </p>
                                      <p className="text-[10px] text-[#CDE0E8]/60 truncate">
                                        {altToken.tokenType === 'native'
                                          ? 'Native'
                                          : truncateHash(altToken.contractAddress)}{' '}
                                        · {altToken.decimals} dec
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      {balEntry ? (
                                        <span className="text-[10px] text-[#E8F1F5] block">
                                          Bal: {balEntry.formattedBalance}
                                        </span>
                                      ) : null}
                                      <span className={`text-[9px] ${isSelected ? 'text-[#1686A8] font-bold' : 'text-[#CDE0E8]/60'}`}>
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
                            className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                              effectiveToken === token.symbol
                                ? 'glass-tint-teal text-[#F3F8FA]'
                                : 'glass-inset text-[#CDE0E8]/70 hover:text-[#F3F8FA] hover:border-[#1686A8]/40'
                            }`}
                          >
                            <p className="text-xs font-bold font-mono">{token.symbol}</p>
                            <span className="text-[10px] text-[#CDE0E8]/60 block">
                              {token.isNative ? 'Native' : 'ERC-20'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Web3 Wallet State & Real On-Chain Token Detection */}
                  {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && (
                    <div className="p-4 rounded-xl glass-inset space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-[#CDE0E8]/65">WALLET STATUS</span>
                        <div className="flex items-center gap-2">
                          {walletState.isConnected && (
                            <button
                              type="button"
                              onClick={() => void refreshWalletBalances()}
                              disabled={isDetectingBalances}
                              className="text-[10px] font-mono text-[#CDE0E8]/70 hover:text-[#1686A8] flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              <RefreshCw
                                size={10}
                                className={isDetectingBalances ? 'animate-spin' : ''}
                              />
                              <span>Refresh Balances</span>
                            </button>
                          )}
                          <span
                            className={`text-[10px] font-mono font-semibold ${
                              walletState.isConnected ? 'text-[#1686A8]' : 'text-[#CDE0E8]/65'
                            }`}
                          >
                            {walletState.isConnected ? 'CONNECTED' : 'DISCONNECTED'}
                          </span>
                        </div>
                      </div>

                      {walletState.isConnected ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs font-mono gap-2">
                            <div className="min-w-0">
                              <p className="text-[#F3F8FA] truncate">
                                {truncateHash(walletState.address || '')}
                              </p>
                              <p className="text-[10px] text-[#CDE0E8]/65">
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
                            <div className="p-3 rounded-xl glass-tint-crimson flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <div className="flex items-start gap-2">
                                <AlertTriangle
                                  size={14}
                                  className="text-[#D71927] shrink-0 mt-0.5"
                                />
                                <p className="text-[#F3F8FA] text-[11px] leading-snug">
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
                                className="px-3 py-1.5 rounded-lg glass-btn-crimson disabled:opacity-50 text-[10px] uppercase font-bold shrink-0 cursor-pointer"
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
                              <div className="p-3 rounded-xl glass-tint-cocoa space-y-2 text-[11px]">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle
                                    size={14}
                                    className="text-[#8B5A3C] shrink-0 mt-0.5"
                                  />
                                  <div className="space-y-1 text-[#F3F8FA]">
                                    <p className="font-semibold text-[#F4E6DC]">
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
                                          className="space-y-1 text-[#F4E6DC]/85 leading-relaxed"
                                        >
                                          <p>
                                            Your wallet holds{' '}
                                            <span className="font-mono font-semibold text-[#F3F8FA]">
                                              {conflict.formattedBalance}{' '}
                                              {conflict.token.onChainSymbol || conflict.token.symbol}
                                            </span>{' '}
                                            on contract{' '}
                                            <span className="font-mono text-[#F3F8FA]">
                                              {truncateHash(conflict.token.contractAddress)}
                                            </span>{' '}
                                            ({conflict.token.displayName}), which is a separate
                                            contract from this invoice&apos;s requested{' '}
                                            <span className="font-mono text-[#F3F8FA]">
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
                                              className="px-2.5 py-1 rounded-lg glass-btn-cocoa text-[10px] font-mono font-bold cursor-pointer"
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
                          <div className="pt-2 border-t border-white/10 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[#CDE0E8]/65">
                                Detected Balances on {invoiceNetwork?.shortName || `Chain ${invoiceChainId}`}
                              </span>
                              {isDetectingBalances && (
                                <span className="text-[10px] font-mono text-[#1686A8]">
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
                                      className={`p-2 rounded-lg border text-[10px] font-mono flex items-center justify-between gap-2 ${
                                        isSelected
                                          ? 'glass-tint-teal'
                                          : 'bg-white/[0.03] border-white/10'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <p className="text-[#F3F8FA] truncate">
                                          {entry.token.displayName}
                                        </p>
                                        <p className="text-[#CDE0E8]/60 truncate">
                                          {entry.token.tokenType === 'native'
                                            ? 'Native'
                                            : truncateHash(entry.token.contractAddress)}{' '}
                                          · {VERIFICATION_LABELS[entry.token.verificationStatus]}
                                        </p>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <p className="text-[#F3F8FA] font-semibold">
                                          {entry.formattedBalance}{' '}
                                          {entry.token.onChainSymbol || entry.token.symbol}
                                        </p>
                                        <span
                                          className={`text-[9px] font-semibold ${
                                            statusLabel === 'Sufficient' ||
                                            statusLabel === 'Accepted Alt'
                                              ? 'text-[#1686A8]'
                                              : statusLabel === 'Insufficient' ||
                                                statusLabel === 'RPC Error'
                                              ? 'text-[#D71927]'
                                              : 'text-[#CDE0E8]/60'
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
                              <p className="text-[10px] font-mono text-[#CDE0E8]/60 flex items-center gap-1.5">
                                <Info size={11} className="text-[#1686A8]" />
                                <span>No supported token balance data loaded yet.</span>
                              </p>
                            ) : null}
                          </div>

                          {/* Exact Shortfall Warning for Selected Payment Token */}
                          {isSelectedTokenShortfall && selectedTokenBalanceEntry && (
                            <div className="p-2.5 rounded-xl glass-tint-crimson text-[11px] font-mono text-[#F3F8FA] leading-relaxed">
                              Insufficient {effectiveToken} on{' '}
                              {isEffectiveNative
                                ? invoiceNetworkName
                                : truncateHash(canonicalTokenAddress)}
                              . Required:{' '}
                              <span className="text-white font-bold">
                                {payableAmount} {effectiveToken}
                              </span>{' '}
                              · Available:{' '}
                              <span className="text-white font-bold">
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
                          className="w-full py-2.5 rounded-lg glass-btn-ghost text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Wallet size={14} className="text-[#1686A8]" />
                          <span>Connect MetaMask Wallet</span>
                        </button>
                      )}

                      {walletState.error && (
                        <p className="text-xs text-[#D71927]">{walletState.error}</p>
                      )}
                    </div>
                  )}

                  {/* Address validation warning if invoice/merchant vault address is invalid */}
                  {(paymentMode === 'blockchain' || isLiveSepoliaInvoice) && checkoutAddressError && (
                    <div className="p-3.5 rounded-xl glass-tint-crimson flex items-start gap-2.5 text-xs">
                      <AlertTriangle size={16} className="text-[#D71927] shrink-0 mt-0.5" />
                      <div className="space-y-1 text-left">
                        <p className="font-semibold text-[#F3F8FA]">Invalid Payment Address Configuration</p>
                        <p className="text-[#E8F1F5]/90 font-mono leading-relaxed break-all">
                          {checkoutAddressError}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Status or Progress Feedback */}
                  {processingState !== 'idle' && (
                    <div
                      className={`p-3.5 rounded-xl flex items-center gap-3 text-xs ${
                        processingState === 'failed' ? 'glass-tint-crimson' : 'glass-tint-teal'
                      }`}
                    >
                      {processingState === 'submitting' || processingState === 'verifying' ? (
                        <RefreshCw size={16} className="animate-spin text-[#1686A8] shrink-0" />
                      ) : processingState === 'failed' ? (
                        <AlertTriangle size={16} className="text-[#D71927] shrink-0" />
                      ) : null}
                      <span className="text-[#F3F8FA] font-mono leading-relaxed">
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
                    className={`w-full py-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      paymentMode === 'demo' && !isLiveSepoliaInvoice
                        ? 'glass-btn-cocoa'
                        : 'glass-btn-primary'
                    }`}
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
            <div className="p-4 bg-white/[0.02] border-t border-white/10 flex items-center justify-between text-[11px] text-[#CDE0E8]/65">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[#1686A8]" />
                <span>Verified non-custodial settlement</span>
              </span>
              <span className="font-mono">WEYVORA v1.0.4</span>
            </div>
          </div>
        )}
      </main>

      {/* Global Bottom Security Note */}
      <footer className="py-4 border-t border-white/10 glass-nav text-center text-xs text-[#CDE0E8]/60 font-mono relative z-10">
        WEYVORA Enterprise Infrastructure · Multi-Stablecoin &amp; Network-Aware Checkout
      </footer>
    </div>
  );
};
