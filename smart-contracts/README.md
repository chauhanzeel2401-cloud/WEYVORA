# WEYVORA Smart Contracts

This directory contains the Solidity smart-contract source code for WEYVORA, kept cleanly separated from the `frontend/` and `backend/` application tiers.

## Contracts

### `contracts/WeyvoraPaymentGateway.sol`

- **Compiler**: `pragma solidity ^0.8.20`
- **Features**:
  - `registerInvoice(bytes32 invoiceHash, address merchant, address tokenAddress, uint256 amount)`: Owner-gated on-chain invoice registration with duplicate-registration protection.
  - `settleInvoice(bytes32 invoiceHash)`: Reentrancy-protected (`nonReentrant`) settlement supporting both native ETH (`address(0)`) and ERC-20 stablecoins (`USDC`, `USDT`, `DAI`) via `transferFrom`.
  - `refundPayment(bytes32 invoiceHash, uint256 refundAmount, string reason)`: Merchant/owner-authorized partial or full refund tracking with over-refund prevention.
- **Events**: `InvoiceRegistered`, `PaymentSettled`, `RefundIssued`, `TokenWhitelisted`.

## Application Integration

Contract ABIs, Ethereum Sepolia testnet token addresses, and frontend wallet/RPC interaction logic remain inside the application directories (`frontend/src/contracts/WeyvoraPaymentGateway.ts`, `frontend/src/services/walletService.ts`, and `backend/src/services/blockchainVerifier.ts`).

To compile or deploy `WeyvoraPaymentGateway.sol` independently, open `contracts/WeyvoraPaymentGateway.sol` in [Remix IDE](https://remix.ethereum.org) or your preferred Solidity toolchain targeting Ethereum Sepolia (Chain ID `11155111`).
