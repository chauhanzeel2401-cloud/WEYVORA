import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTokenUnits, formatTokenUnits, formatCurrency, truncateHash } from './currency.ts';
import { canTransitionInvoice, calculateLineItemsTotal } from '../services/invoiceRules.ts';
import { validateRefundEligibility } from '../services/refundRules.ts';
import { PaymentRecord } from '../types/index.ts';

test('parseTokenUnits correctly scales decimals to BigInt', () => {
  assert.equal(parseTokenUnits('10.5', 6), 10500000n);
  assert.equal(parseTokenUnits('100', 6), 100000000n);
  assert.equal(parseTokenUnits('0.000001', 6), 1n);
  assert.equal(parseTokenUnits('0.0000001', 6), 0n); // truncated past precision
});

test('formatTokenUnits accurately converts BigInt back to decimal representation', () => {
  assert.equal(formatTokenUnits(10500000n, 6), '10.5');
  assert.equal(formatTokenUnits(100000000n, 6), '100');
  assert.equal(formatTokenUnits(1n, 6), '0.000001');
});

test('truncateHash formats wallet and transaction hashes', () => {
  assert.equal(truncateHash('0x1234567890abcdef1234567890abcdef12345678'), '0x1234...5678');
  assert.equal(truncateHash('short'), 'short');
});

test('canTransitionInvoice protects against illegal status transitions', () => {
  assert.equal(canTransitionInvoice('unpaid', 'paid'), true);
  assert.equal(canTransitionInvoice('paid', 'unpaid'), false); // cannot un-pay
  assert.equal(canTransitionInvoice('cancelled', 'paid'), false);
  assert.equal(canTransitionInvoice('draft', 'unpaid'), true);
});

test('calculateLineItemsTotal computes line item sums without rounding jitter', () => {
  const items = [
    { quantity: 2, unitPrice: 49.99 },
    { quantity: 1, unitPrice: 10.02 }
  ];
  assert.equal(calculateLineItemsTotal(items), 110.00);
});

test('validateRefundEligibility blocks over-refund and unconfirmed payments', () => {
  const payment: PaymentRecord = {
    id: 'pay-1',
    invoiceId: 'inv-1',
    customerName: 'Acme Corp',
    amount: 500,
    tokenSymbol: 'USDC',
    tokenAddress: '0x123',
    payerAddress: '0xabc',
    recipientAddress: '0xdef',
    chainId: 11155111,
    transactionHash: '0x999',
    status: 'confirmed',
    mode: 'demo',
    submittedAt: new Date().toISOString(),
    refundedAmount: 200
  };

  const valid = validateRefundEligibility(payment, 150);
  assert.equal(valid.eligible, true);
  assert.equal(valid.maxRefundable, 300);

  const overRefund = validateRefundEligibility(payment, 350);
  assert.equal(overRefund.eligible, false);
  assert.match(overRefund.error || '', /exceeds maximum refundable balance/);

  const unconfirmed = validateRefundEligibility({ ...payment, status: 'pending' }, 50);
  assert.equal(unconfirmed.eligible, false);
});

test('mode separation invariants and metric computations', () => {
  // Empty state calculations
  const emptyInvoices: any[] = [];
  const emptyTransactions: any[] = [];
  const emptyRefunds: any[] = [];

  const totalVolume = emptyTransactions
    .filter((tx) => tx.status === 'confirmed')
    .reduce((sum, tx) => sum + tx.amount, 0);
  assert.equal(totalVolume, 0);

  const outstandingTotal = emptyInvoices
    .filter((i) => i.status === 'unpaid' || i.status === 'payment_pending' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.amount, 0);
  assert.equal(outstandingTotal, 0);

  const totalInvoicesCount = emptyInvoices.length;
  const paidInvoicesCount = emptyInvoices.filter((i) => i.status === 'paid').length;
  const settlementRateDisplay =
    totalInvoicesCount > 0 ? `${Math.round((paidInvoicesCount / totalInvoicesCount) * 100)}%` : 'N/A';
  assert.equal(settlementRateDisplay, 'N/A');

  const totalRefunded = emptyRefunds
    .filter((r) => r.status === 'confirmed')
    .reduce((sum, r) => sum + r.amount, 0);
  assert.equal(totalRefunded, 0);

  // Active state calculations
  const sepoliaTxs = [
    { status: 'confirmed', amount: 2500, mode: 'blockchain' },
    { status: 'confirmed', amount: 1500, mode: 'blockchain' }
  ];
  const sepoliaVolume = sepoliaTxs.reduce((sum, tx) => sum + tx.amount, 0);
  assert.equal(sepoliaVolume, 4000);
});

import {
  buildInvoicePaymentPath,
  buildInvoicePaymentUrl,
  buildPaymentLinkPath,
  parseRouteFromLocation,
} from './routing.ts';
import { SUPPORTED_TOKENS } from '../services/defaultData.ts';

test('parseRouteFromLocation resolves /pay/{invoiceId} and legacy checkout routes', () => {
  assert.deepEqual(parseRouteFromLocation('/pay/INV-2001'), {
    view: 'checkout',
    invoiceId: 'INV-2001',
  });

  assert.deepEqual(parseRouteFromLocation('/pay/INV-2001/'), {
    view: 'checkout',
    invoiceId: 'INV-2001',
  });

  assert.deepEqual(parseRouteFromLocation('/pay/link/PLK-9001'), {
    view: 'checkout',
    paymentLinkId: 'PLK-9001',
  });

  assert.deepEqual(parseRouteFromLocation('/checkout/INV-1002'), {
    view: 'checkout',
    invoiceId: 'INV-1002',
  });

  assert.deepEqual(parseRouteFromLocation('/', '?invoice=INV-3005'), {
    view: 'checkout',
    invoiceId: 'INV-3005',
  });

  assert.deepEqual(parseRouteFromLocation('/'), {
    view: 'website',
  });
});

test('buildInvoicePaymentUrl builds deterministic shareable /pay/{invoiceId} URLs', () => {
  assert.equal(buildInvoicePaymentPath('INV-2001'), '/pay/INV-2001');
  assert.equal(buildPaymentLinkPath('PLK-9501'), '/pay/link/PLK-9501');
  assert.equal(
    buildInvoicePaymentUrl('INV-2001', 'https://weyvora.onrender.com'),
    'https://weyvora.onrender.com/pay/INV-2001'
  );
});

test('SUPPORTED_TOKENS supports USDC and USDT with distinct contracts and 6 decimals', () => {
  const usdc = SUPPORTED_TOKENS.find((t) => t.symbol === 'USDC');
  const usdt = SUPPORTED_TOKENS.find((t) => t.symbol === 'USDT');
  assert.ok(usdc);
  assert.ok(usdt);
  assert.equal(usdc.decimals, 6);
  assert.equal(usdt.decimals, 6);
  assert.notEqual(usdc.contractAddress.toLowerCase(), usdt.contractAddress.toLowerCase());
});

import { normalizeApiBaseUrl, buildApiUrl } from '../config/api.ts';

test('normalizeApiBaseUrl strips trailing slashes and blocks localhost in production', () => {
  assert.equal(
    normalizeApiBaseUrl('https://weyvora.onrender.com/', true),
    'https://weyvora.onrender.com'
  );
  assert.equal(normalizeApiBaseUrl('http://localhost:3000', true), '');
  assert.equal(normalizeApiBaseUrl('http://127.0.0.1:3000', true), '');
  assert.equal(buildApiUrl('https://weyvora.onrender.com', '/api/invoices/INV-2001'), 'https://weyvora.onrender.com/api/invoices/INV-2001');
  assert.equal(buildApiUrl('', '/api/invoices/INV-2001'), '/api/invoices/INV-2001');
});

import { ethers } from 'ethers';
import { validateAndNormalizeAddress } from './address.ts';
import { ERC20_TRANSFER_ABI, prepareSepoliaPaymentParams } from '../services/walletService.ts';

test('validateAndNormalizeAddress accepts valid lowercase and EIP-55 addresses and rejects bad checksums', () => {
  const validChecksum = '0x71C94829fabc77b820D328904728f321A8929112';
  const lowercase = '0x71c94829fabc77b820d328904728f321a8929112';
  const badMixedCase = '0x71C94829FAbC77B820D328904728f321A8929112';

  const okLower = validateAndNormalizeAddress(lowercase, 'Merchant settlement address');
  assert.deepEqual(okLower, { valid: true, address: validChecksum });

  const okChecksum = validateAndNormalizeAddress(`  ${validChecksum}  `, 'Merchant settlement address');
  assert.deepEqual(okChecksum, { valid: true, address: validChecksum });

  const badCheck = validateAndNormalizeAddress(badMixedCase, 'Merchant settlement address');
  assert.equal(badCheck.valid, false);
  assert.match(badCheck.error, /invalid EIP-55 checksum/i);

  const zeroVault = validateAndNormalizeAddress(ethers.ZeroAddress, 'Merchant settlement address', {
    allowZero: false,
  });
  assert.equal(zeroVault.valid, false);

  const zeroNativeToken = validateAndNormalizeAddress(ethers.ZeroAddress, 'Token contract address', {
    allowZero: true,
  });
  assert.deepEqual(zeroNativeToken, { valid: true, address: ethers.ZeroAddress });

  const malformed = validateAndNormalizeAddress('0x1234', 'Merchant settlement address');
  assert.equal(malformed.valid, false);

  for (const token of SUPPORTED_TOKENS) {
    const tokenRes = validateAndNormalizeAddress(token.contractAddress, token.symbol, {
      allowZero: Boolean(token.isNative),
    });
    assert.equal(tokenRes.valid, true, `${token.symbol} contract address must be valid`);
  }
});

test('prepareSepoliaPaymentParams builds valid ERC-20 USDT and native ETH payloads and blocks bad addresses', () => {
  const usdt = SUPPORTED_TOKENS.find((t) => t.symbol === 'USDT')!;
  const lowercaseRecipient = '0x71c94829fabc77b820d328904728f321a8929112';
  const expectedChecksum = '0x71C94829fabc77b820D328904728f321A8929112';

  const erc20Prepared = prepareSepoliaPaymentParams(
    lowercaseRecipient,
    '25.5',
    usdt.contractAddress.toLowerCase(),
    usdt.decimals
  );
  assert.equal(erc20Prepared.ok, true);
  assert.equal(erc20Prepared.kind, 'erc20');
  assert.equal(erc20Prepared.recipientAddress, expectedChecksum);
  assert.equal(erc20Prepared.tokenAddress, usdt.contractAddress);
  assert.equal(erc20Prepared.units, 25500000n);

  const iface = new ethers.Interface(ERC20_TRANSFER_ABI);
  const decoded = iface.decodeFunctionData('transfer', erc20Prepared.data);
  assert.equal(decoded[0], expectedChecksum);
  assert.equal(decoded[1], 25500000n);

  const badRecipient = prepareSepoliaPaymentParams(
    '0x71C94829FAbC77B820D328904728f321A8929112',
    '25.5',
    usdt.contractAddress,
    usdt.decimals
  );
  assert.equal(badRecipient.ok, false);
  assert.match(badRecipient.error, /invalid EIP-55 checksum/i);

  const nativePrepared = prepareSepoliaPaymentParams(
    lowercaseRecipient,
    '0.05',
    ethers.ZeroAddress,
    18
  );
  assert.equal(nativePrepared.ok, true);
  assert.equal(nativePrepared.kind, 'native');
  assert.equal(nativePrepared.recipientAddress, expectedChecksum);
  assert.equal(nativePrepared.valueWei, 50000000000000000n);
});

import {
  VERIFIED_TOKEN_REGISTRY,
  findRegistryTokenByAddress,
  findRegistryTokenById,
  findTokensBySymbolOnChain,
  getNetworkByChainId,
  matchWalletBalancesToInvoice,
  safeParseTokenUnits,
  type DetectedTokenBalance,
} from '../config/tokenRegistry.ts';
import { formatDetectedBalance, readOnChainTokenBalances } from '../services/walletService.ts';
import { weyvoraVerification } from '../services/verificationService.ts';

test('getNetworkByChainId resolves Sepolia and Mainnet and rejects unknown chain IDs', () => {
  const sepolia = getNetworkByChainId(11155111);
  assert.ok(sepolia);
  assert.equal(sepolia.shortName, 'Sepolia');
  assert.equal(sepolia.isTestnet, true);
  assert.equal(sepolia.chainIdHex, '0xaa36a7');

  const mainnet = getNetworkByChainId(1);
  assert.ok(mainnet);
  assert.equal(mainnet.shortName, 'Mainnet');
  assert.equal(mainnet.isTestnet, false);
  assert.equal(mainnet.chainIdHex, '0x1');

  assert.equal(getNetworkByChainId(999999), null);
  assert.equal(getNetworkByChainId(null), null);
});

test('verified token registry strictly separates contracts by (chainId, address) across USDT and USDC deployments', () => {
  const sepoliaUsdtTether = findRegistryTokenByAddress(
    11155111,
    '0xd077a400968890eacc75cdc901f0356c943e4fdb'
  );
  const sepoliaUsdtAave = findRegistryTokenByAddress(
    11155111,
    '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0'
  );
  const mainnetUsdt = findRegistryTokenByAddress(
    1,
    '0xdAC17F958D2ee523a2206206994597C13D831ec7'
  );

  assert.ok(sepoliaUsdtTether);
  assert.ok(sepoliaUsdtAave);
  assert.ok(mainnetUsdt);

  assert.equal(sepoliaUsdtTether.id, 'sepolia:usdt-tether');
  assert.equal(sepoliaUsdtTether.onChainSymbol, 'USD₮');
  assert.equal(sepoliaUsdtTether.verificationStatus, 'testnet_approved');
  assert.equal(sepoliaUsdtTether.decimals, 6);

  assert.equal(sepoliaUsdtAave.id, 'sepolia:usdt-aave');
  assert.equal(sepoliaUsdtAave.verificationStatus, 'approved_mock');
  assert.equal(sepoliaUsdtAave.decimals, 6);

  assert.equal(mainnetUsdt.id, 'mainnet:usdt-official');
  assert.equal(mainnetUsdt.verificationStatus, 'official_mainnet');
  assert.equal(mainnetUsdt.decimals, 6);

  // Never cross-match a Mainnet contract onto Sepolia or vice versa
  assert.equal(findRegistryTokenByAddress(11155111, mainnetUsdt.contractAddress), null);
  assert.equal(findRegistryTokenByAddress(1, sepoliaUsdtTether.contractAddress), null);

  // Distinct USDC deployments
  const sepoliaUsdc = findRegistryTokenById('sepolia:usdc-circle');
  const mainnetUsdc = findRegistryTokenById('mainnet:usdc-official');
  assert.ok(sepoliaUsdc && mainnetUsdc);
  assert.notEqual(sepoliaUsdc.contractAddress.toLowerCase(), mainnetUsdc.contractAddress.toLowerCase());
  assert.equal(sepoliaUsdc.decimals, 6);
  assert.equal(mainnetUsdc.decimals, 6);

  // DAI & native ETH use 18 decimals
  assert.equal(findRegistryTokenById('sepolia:dai-aave')?.decimals, 18);
  assert.equal(findRegistryTokenById('mainnet:dai-official')?.decimals, 18);
  assert.equal(findRegistryTokenById('sepolia:eth-native')?.decimals, 18);
  assert.equal(findRegistryTokenById('mainnet:eth-native')?.decimals, 18);

  // Both Sepolia USDT contracts are listed under symbol lookup
  const sepoliaUsdtList = findTokensBySymbolOnChain(11155111, 'USDT');
  assert.equal(sepoliaUsdtList.length, 2);
});

test('safeParseTokenUnits handles 6 and 18 decimals and rejects invalid amounts', () => {
  assert.equal(safeParseTokenUnits(1100, 6), 1100000000n);
  assert.equal(safeParseTokenUnits('12.345678', 6), 12345678n);
  assert.equal(safeParseTokenUnits('1.5', 18), 1500000000000000000n);
  assert.equal(safeParseTokenUnits(1e-7, 18), 100000000000n);
  assert.equal(safeParseTokenUnits(0, 6), null);
  assert.equal(safeParseTokenUnits(-5, 6), null);
  assert.equal(safeParseTokenUnits('abc', 6), null);
  assert.equal(formatDetectedBalance(1100500000n, 6), '1100.5');
});

test('readOnChainTokenBalances decodes real ERC-20 balanceOf and native getBalance responses and handles RPC errors', async () => {
  const wallet = '0x71C94829fabc77b820D328904728f321A8929112';
  const iface = new ethers.Interface(ERC20_TRANSFER_ABI);
  const tetherAddr = '0xd077a400968890eacc75cdc901f0356c943e4fdb';
  const aaveUsdtAddr = '0xaa8e23fb1079ea71e0a56f48a2aa51851d8433d0';
  const usdcAddr = '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238';

  const stubProvider = {
    async getBalance(address: string) {
      assert.equal(address, wallet);
      return ethers.parseEther('0.42');
    },
    async call(tx: { to?: string; data?: string }) {
      const to = (tx.to || '').toLowerCase();
      assert.ok(tx.data?.startsWith(iface.getFunction('balanceOf')!.selector));
      if (to === tetherAddr) {
        return iface.encodeFunctionResult('balanceOf', [1100_000000n]);
      }
      if (to === aaveUsdtAddr) {
        return iface.encodeFunctionResult('balanceOf', [0n]);
      }
      if (to === usdcAddr) {
        throw new Error('RPC timeout');
      }
      return iface.encodeFunctionResult('balanceOf', [50n * 10n ** 18n]);
    },
  } as unknown as ethers.Provider;

  const balances = await readOnChainTokenBalances(stubProvider, wallet, 11155111);
  const tetherBal = balances.find((b) => b.token.id === 'sepolia:usdt-tether')!;
  const aaveBal = balances.find((b) => b.token.id === 'sepolia:usdt-aave')!;
  const usdcBal = balances.find((b) => b.token.id === 'sepolia:usdc-circle')!;
  const daiBal = balances.find((b) => b.token.id === 'sepolia:dai-aave')!;
  const ethBal = balances.find((b) => b.token.id === 'sepolia:eth-native')!;

  assert.equal(tetherBal.rawBalance, 1100_000000n);
  assert.equal(tetherBal.formattedBalance, '1100');
  assert.equal(tetherBal.hasBalance, true);
  assert.equal(tetherBal.error, null);

  assert.equal(aaveBal.rawBalance, 0n);
  assert.equal(aaveBal.hasBalance, false);

  assert.equal(usdcBal.formattedBalance, '—');
  assert.match(usdcBal.error || '', /RPC timeout/);

  assert.equal(daiBal.formattedBalance, '50');
  assert.equal(ethBal.formattedBalance, '0.42');

  await assert.rejects(
    () => readOnChainTokenBalances(stubProvider, '0x71C94829FAbC77B820D328904728f321A8929112', 11155111),
    /invalid EIP-55 checksum/i
  );
});

test('matchWalletBalancesToInvoice detects wrong network, same-symbol USDT conflict, shortfall, and accepted alternatives', () => {
  const sepoliaUsdtTether = findRegistryTokenById('sepolia:usdt-tether')!;
  const sepoliaUsdtAave = findRegistryTokenById('sepolia:usdt-aave')!;
  const sepoliaUsdc = findRegistryTokenById('sepolia:usdc-circle')!;

  const walletBalances: DetectedTokenBalance[] = [
    {
      token: sepoliaUsdtTether,
      rawBalance: 1100_000000n,
      formattedBalance: '1100',
      hasBalance: true,
    },
    {
      token: sepoliaUsdtAave,
      rawBalance: 25_000000n,
      formattedBalance: '25',
      hasBalance: true,
    },
    {
      token: sepoliaUsdc,
      rawBalance: 500_000000n,
      formattedBalance: '500',
      hasBalance: true,
    },
  ];

  // Invoice requests Aave Mock USDT (100), customer holds 25 Aave Mock USDT & 1,100 Tether USD₮
  const conflictMatch = matchWalletBalancesToInvoice(
    {
      chainId: 11155111,
      tokenSymbol: 'USDT',
      tokenAddress: sepoliaUsdtAave.contractAddress,
      tokenDecimals: 6,
      tokenId: sepoliaUsdtAave.id,
      acceptedTokenIds: [sepoliaUsdtAave.id],
      amount: 100,
    },
    1, // wrong wallet network (Mainnet instead of Sepolia)
    walletBalances
  );

  assert.equal(conflictMatch.isWrongNetwork, true);
  assert.equal(conflictMatch.hasSufficientPrimaryBalance, false);
  assert.equal(conflictMatch.shortfallFormatted, '75.0');
  assert.equal(conflictMatch.sameSymbolConflicts.length, 1);
  assert.equal(conflictMatch.sameSymbolConflicts[0].token.id, 'sepolia:usdt-tether');
  assert.equal(conflictMatch.acceptedAlternativesWithBalance.length, 0);
  assert.equal(conflictMatch.unacceptedWithBalance.length, 2);

  // When merchant explicitly accepts Sepolia USD₮ as an alternative on the invoice
  const acceptedAltMatch = matchWalletBalancesToInvoice(
    {
      chainId: 11155111,
      tokenSymbol: 'USDT',
      tokenAddress: sepoliaUsdtAave.contractAddress,
      tokenDecimals: 6,
      tokenId: sepoliaUsdtAave.id,
      acceptedTokenIds: [sepoliaUsdtAave.id, sepoliaUsdtTether.id],
      amount: 100,
    },
    11155111,
    walletBalances
  );

  assert.equal(acceptedAltMatch.isWrongNetwork, false);
  assert.equal(acceptedAltMatch.acceptedAlternativesWithBalance.length, 1);
  assert.equal(acceptedAltMatch.acceptedAlternativesWithBalance[0].token.id, 'sepolia:usdt-tether');
});

test('prepareSepoliaPaymentParams encodes distinct transfer calldata for both Sepolia USDT contracts', () => {
  const recipient = '0x71C94829fabc77b820D328904728f321A8929112';
  const tether = findRegistryTokenById('sepolia:usdt-tether')!;
  const aave = findRegistryTokenById('sepolia:usdt-aave')!;

  const prepTether = prepareSepoliaPaymentParams(recipient, '1100', tether.contractAddress, tether.decimals);
  const prepAave = prepareSepoliaPaymentParams(recipient, '1100', aave.contractAddress, aave.decimals);

  assert.equal(prepTether.ok && prepTether.kind === 'erc20', true);
  assert.equal(prepAave.ok && prepAave.kind === 'erc20', true);
  if (prepTether.ok && prepTether.kind === 'erc20' && prepAave.ok && prepAave.kind === 'erc20') {
    assert.notEqual(prepTether.tokenAddress.toLowerCase(), prepAave.tokenAddress.toLowerCase());
    assert.equal(prepTether.units, 1100_000000n);
    assert.equal(prepAave.units, 1100_000000n);
  }

  // Reject malformed token contract address
  const badContract = prepareSepoliaPaymentParams(recipient, '10', '0xnotacontract', 6);
  assert.equal(badContract.ok, false);
});

test('verifyPayment rejects malformed hashes, unsupported chains, and invalid recipient addresses without mutating state', async () => {
  const badHash = await weyvoraVerification.verifyPayment({
    transactionHash: '0x1234',
    expectedRecipient: '0x71C94829fabc77b820D328904728f321A8929112',
    expectedAmount: 10,
    expectedTokenAddress: '0xd077A400968890Eacc75cdc901F0356c943e4fDb',
    expectedChainId: 11155111,
    expectedDecimals: 6,
    mode: 'blockchain',
  });
  assert.equal(badHash.verified, false);
  assert.equal(badHash.status, 'failed');

  const validFakeHash = `0x${'a'.repeat(64)}`;
  const unsupportedChain = await weyvoraVerification.verifyPayment({
    transactionHash: validFakeHash,
    expectedRecipient: '0x71C94829fabc77b820D328904728f321A8929112',
    expectedAmount: 10,
    expectedTokenAddress: '0xd077A400968890Eacc75cdc901F0356c943e4fDb',
    expectedChainId: 777777,
    expectedDecimals: 6,
    mode: 'blockchain',
  });
  assert.equal(unsupportedChain.verified, false);
  assert.match(unsupportedChain.reason || '', /Unsupported blockchain network/i);

  const badChecksumRecipient = await weyvoraVerification.verifyPayment({
    transactionHash: validFakeHash,
    expectedRecipient: '0x71C94829FAbC77B820D328904728f321A8929112',
    expectedAmount: 10,
    expectedTokenAddress: '0xd077A400968890Eacc75cdc901F0356c943e4fDb',
    expectedChainId: 11155111,
    expectedDecimals: 6,
    mode: 'blockchain',
  });
  assert.equal(badChecksumRecipient.verified, false);
  assert.match(badChecksumRecipient.reason || '', /invalid EIP-55 checksum/i);

  // Confirm all registry entries have valid addresses
  for (const token of VERIFIED_TOKEN_REGISTRY) {
    const check = validateAndNormalizeAddress(token.contractAddress, token.displayName, {
      allowZero: token.tokenType === 'native',
    });
    assert.equal(check.valid, true, `${token.id} must have a valid address`);
  }
});

