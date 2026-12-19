# WEYVORA

> **Multi-stablecoin, network-aware payment infrastructure for creating invoices, accepting direct wallet settlements, and verifying Ethereum transactions against PostgreSQL.**

WEYVORA is a full-stack stablecoin merchant payment platform built with React, Vite, Express, Drizzle ORM, PostgreSQL, Firebase Authentication, and ethers.js v6. It enables merchants to register business profiles, manage customers, issue multi-stablecoin invoices and reusable payment links, accept direct ERC-20 or native ETH payments through MetaMask, and verify on-chain settlement before updating the accounting ledger.

---

## Table of Contents

1. [Project Title and Introduction](#1-project-title-and-introduction)
2. [Project Overview](#2-project-overview)
3. [Features](#3-features)
4. [Technology Stack](#4-technology-stack)
5. [System Architecture](#5-system-architecture)
6. [Application Workflow](#6-application-workflow)
7. [Stablecoin and Blockchain Integration](#7-stablecoin-and-blockchain-integration)
8. [Smart Contracts](#8-smart-contracts)
9. [Backend Documentation](#9-backend-documentation)
10. [Database Documentation](#10-database-documentation)
11. [API Documentation](#11-api-documentation)
12. [Project Folder Structure](#12-project-folder-structure)
13. [Installation and Local Setup](#13-installation-and-local-setup)
14. [Environment Variables](#14-environment-variables)
15. [Running the Application](#15-running-the-application)
16. [Deployment Guide](#16-deployment-guide)
17. [Security Considerations](#17-security-considerations)
18. [Error Handling and Troubleshooting](#18-error-handling-and-troubleshooting)
19. [Testing](#19-testing)
20. [Limitations](#20-limitations)
21. [Future Improvements](#21-future-improvements)
22. [Contributing](#22-contributing)
23. [License](#23-license)
24. [Acknowledgements](#24-acknowledgements)
25. [Contact and Project Links](#25-contact-and-project-links)

---

## 1. Project Title and Introduction

**WEYVORA — Stablecoin Payment Infrastructure**

### Problem Statement

Accepting stablecoins for business invoicing frequently breaks down in three practical ways:

- **Ambiguous token identity:** On testnets (and across networks), multiple ERC-20 contracts share the same display symbol such as `USDT`. Hardcoding a single contract address leads to `ERC20: transfer amount exceeds balance` failures when a customer holds a different deployment of the same symbol.
- **Address formatting and checksum errors:** Mixed-case Ethereum addresses entered manually can fail `ethers.js` v6 strict EIP-55 checksum validation during checkout, blocking legitimate payments or silently risking typos if handled incorrectly.
- **Trust gap in payment confirmation:** Client-side UI claims alone cannot confirm settlement. Merchants need server-side verification against an EVM JSON-RPC node checking transaction status, network chain ID, token contract address, recipient address, transferred amount, and transaction hash uniqueness.

### Solution Provided

WEYVORA resolves these issues in one unified application:

- A **centralized, chain-scoped Verified Token Registry** keying every token strictly by `(chainId, contractAddress)` with explicit decimal precision (`6` or `18`), verification status, and optional on-chain custom ERC-20 contract verification.
- **Strict EIP-55 validation via ethers.js v6** that accepts valid lowercase/uppercase addresses (normalizing them to checksummed casing) while rejecting mistyped mixed-case addresses before saving settings or constructing payment calldata.
- **Server-side on-chain verification** checking RPC chain ID, receipt status, exact native ETH value or ERC-20 `Transfer(address,address,uint256)` event logs emitted by the expected token contract, minimum transferred units, and PostgreSQL replay protection.
- **Dual workspace modes** (`demo` simulation and `sepolia` blockchain mode) with live Server-Sent Events (SSE) synchronization between customer checkout and the merchant dashboard.

### Project Objectives

1. Provide a merchant-facing dashboard for end-to-end invoice, customer, payment link, transaction, and refund ledger management backed by PostgreSQL.
2. Deliver shareable, zero-account customer checkout links (`/pay/:invoiceId` and `/pay/link/:linkId`) compatible with MetaMask desktop and mobile browsers.
3. Prevent same-symbol ERC-20 mismatches through a verified multi-stablecoin registry and live on-chain balance detection.
4. Keep blockchain verification authoritative on the backend so invoices cannot be falsely marked `paid`.

---

## 2. Project Overview

### What WEYVORA Does

WEYVORA combines three interfaces in a single monorepo SPA + API server:

- **Public Marketing Landing Page (`/`):** Introduces the platform, workflow, capabilities, and reference contract overview.
- **Authenticated Merchant Dashboard (`/dashboard`):** Protected by Google Sign-In via Firebase Authentication. Supports switching between **Demo** mode (seeded sample data and simulated verification) and **Sepolia** mode (clean blockchain-backed workspace on Ethereum Sepolia).
- **Public Customer Checkout (`/pay/:invoiceId`, `/pay/link/:linkId`):** Loads invoice or payment link details from PostgreSQL, detects wallet network and real on-chain token balances via MetaMask or public RPCs, submits direct stablecoin/ETH transfers, and triggers backend verification.

### Target Users

- **Independent merchants, agencies, and SaaS teams** invoicing clients in stablecoins (`USDC`, `USDT`, `DAI`) or native `ETH`.
- **Developers and blockchain evaluators** demonstrating end-to-end Sepolia testnet stablecoin checkout, EIP-55 validation, token registry separation, and server-side receipt verification.
- **End customers** paying invoices or reusable payment links directly from MetaMask without creating a WEYVORA account.

### Merchant and Customer Roles

| Role | Authentication | Capabilities |
| :--- | :--- | :--- |
| **Merchant** | Google Sign-In (Firebase Auth ID token verified server-side via `firebase-admin`) | Register/update business profile, set settlement wallet address, manage accepted chains & tokens, verify custom ERC-20 contracts, create/cancel invoices, manage customers, create/toggle payment links, record refunds, view analytics, export CSV reports, reset/clear workspace modes. |
| **Customer** | Public (no login required; signs transactions with MetaMask) | Open `/pay/:invoiceId` or `/pay/link/:linkId` (or legacy `/checkout/...`, `?invoice=`, `?link=`, `#checkout=` routes), connect wallet, view real token balances, switch network if needed, pay with the invoice's requested token or an explicitly accepted alternative, receive confirmation and block explorer link. |

### Stablecoin Payment Use Case

A merchant issues an invoice denominated in `USDT` (for example, `1100` units of Tether USD `sepolia:usdt-tether` at `0xd077A400968890Eacc75cdc901F0356c943e4fDb`, 6 decimals) and shares `https://<host>/pay/INV-2001`. When the customer connects MetaMask, WEYVORA checks their balance on **each exact contract address** separately, highlights same-symbol conflicts (for example, holding Aave mock `USDT` instead of Sepolia `USD₮`), executes the exact ERC-20 `transfer(recipient, units)` transaction, and only marks the invoice `paid` in PostgreSQL after the backend confirms the receipt and `Transfer` event log on-chain.

### Core Application Workflow

1. Merchant signs in with Google and completes business profile setup (including a valid EIP-55 settlement wallet address).
2. Merchant selects active mode (`demo` or `sepolia`) and optionally configures accepted networks, accepted tokens, or custom verified ERC-20 contracts.
3. Merchant creates an invoice (or reusable payment link) and shares the generated `/pay/:id` URL.
4. Customer opens the checkout page, connects MetaMask, ensures they are on the invoice's chain, and submits the transaction.
5. Backend verifies the transaction hash on-chain (or simulates verification in `demo` mode), prevents replay, persists the transaction atomically in PostgreSQL, marks the invoice `paid`, updates customer totals, creates a notification, and broadcasts an SSE `sync` event so open dashboards refresh automatically.

---

## 3. Features

### Implemented Features

| Area | Status | Details |
| :--- | :--- | :--- |
| **Merchant Authentication & Registration** | Implemented | Google Sign-In via Firebase Auth (`signInWithPopup` with `signInWithRedirect` fallback on `auth/popup-blocked`), `browserLocalPersistence`, automatic token refresh on HTTP `401` in `authFetch`, server-side ID token verification with `firebase-admin`, automatic `users` upsert on authenticated API calls. |
| **Merchant Dashboard** | Implemented | Nine views inside `DashboardLayout`: Overview, Invoices, Payment Links, Customers, Transactions, Refunds, Analytics, Business Settings, and Developer Settings. Includes live mode switcher (`demo` / `sepolia`) and notification bell. |
| **Invoice Creation & Management** | Implemented | Line-item invoices with floating-point-safe total calculation, automatic sequential ID allocation (`INV-1001+` in demo, `INV-2001+` in Sepolia), network & verified token selection, optional accepted alternative tokens, status transitions (`draft`, `unpaid`, `payment_pending`, `paid`, `overdue`, `cancelled`, `expired`), immutable paid invoices, CSV export. |
| **Customer Management** | Implemented | Create customers or auto-create during invoice creation (deduplicated by email within the active mode), tracks `totalInvoiced`, `totalPaid`, `outstanding`, and `invoiceCount`, CSV export. |
| **Payment Links** | Implemented | Fixed or custom-amount reusable links (`PLK-9001+` in demo, `PLK-9501+` in Sepolia), active/inactive toggle, usage count and total collected tracking, public checkout at `/pay/link/:id`. |
| **Customer Checkout Experience** | Implemented | Direct deep links (`/pay/:id`, `/pay/link/:id`, `/checkout/:id`, `/checkout/link/:id`, `?invoice=`, `?link=`, `#checkout=`), wallet balance scanning, wrong-network detection & switch/add prompt, same-symbol token conflict warnings, shortfall calculation, accepted alternative token selection. |
| **Wallet Integration (MetaMask)** | Implemented | `ethers.BrowserProvider` integration, `accountsChanged` and `chainChanged` listeners, `wallet_switchEthereumChain` / `wallet_addEthereumChain` fallback (`4902`), pre-flight chain ID / checksum / ERC-20 `balanceOf()` verification, direct ERC-20 `transfer()` and native ETH `sendTransaction()`. |
| **Multi-Stablecoin Token Registry** | Implemented | Pre-configured Ethereum Sepolia (`11155111`) and Ethereum Mainnet (`1`) registry covering `USDC`, `USDT` (both Tether `USD₮` and Aave mock on Sepolia), `DAI`, and native `ETH`. Supports custom ERC-20 contract verification on-chain via `POST /api/tokens/verify`. |
| **On-Chain Transaction Verification** | Implemented | Backend `verifyEvmTransactionOnChain` checks RPC chain ID, polls receipts (up to 4 retries at 1.5s intervals), verifies `receipt.status === 1`, validates native ETH recipient & value or ERC-20 `Transfer` logs strictly from `expectedTokenAddress`, blocks duplicate hashes across `transactions` and `invoices`. |
| **Transaction History & Refunds** | Implemented | Records confirmed transactions with payer/recipient addresses, chain ID, block number, and tx hash. Supports partial/full refund accounting with over-refund prevention and CSV export. |
| **Real-Time Dashboard Sync** | Implemented | Server-Sent Events (`GET /api/events`) with 25-second heartbeat ping broadcasts workspace `sync` events on mutations so open merchant dashboards stay current. |
| **Visual Design & UI** | Implemented | Glassmorphism visual theme across landing page, dashboard, auth modal, and checkout using brand palette: Coastal Teal Blue (`#1686A8`), Classic Crimson Red (`#D71927`), and Warm Cocoa Brown (`#8B5A3C`). |
| **Data Export** | Implemented | Client-side CSV export for invoices, transactions, refunds, and customers (`frontend/src/services/csvExport.ts`). |
| **Developer Settings Panel** | **Partially Simulated** | Displays copyable `WeyvoraPaymentGateway.sol` source and Remix deployment guide. Note: API keys (`pk_test_...` / `sk_test_...`), webhook test dispatch, and RPC validator tab in this UI are **simulated/placeholder** controls (see [Section 20](#20-limitations)). |

---

## 4. Technology Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React | `^19.0.1` | Component-driven SPA for landing page, merchant dashboard, and customer checkout. |
| **Build Tool** | Vite (`@vitejs/plugin-react`) | `^8.3.0` | Development middleware server and production static bundle builder (`frontend/dist`). |
| **Styling** | Tailwind CSS (`@tailwindcss/vite`, `autoprefixer`) | `^4.3.3` | Utility-first styling with custom Glassmorphism theme tokens in `frontend/src/index.css`. |
| **Animations & Icons** | `motion`, `lucide-react` | `^12.23.24`, `^0.546.0` | UI transitions and crisp vector iconography. |
| **Backend Runtime & HTTP** | Express (`tsx` for dev) | `^4.21.2` | REST API server, SSE event stream, static SPA hosting, and Vite dev middleware host. |
| **Language** | TypeScript | `^7.0.2` | End-to-end static typing across frontend, backend, and shared Drizzle schema. |
| **Bundler / Transpiler** | `esbuild` | `^0.28.0` | Aligned with Vite 8 compatibility for fast transpilation/bundling. |
| **Database** | PostgreSQL (`pg`) | `^8.23.1` | Persistent relational storage (compatible with Render Postgres, Cloud SQL, Neon, Supabase, local Postgres). |
| **ORM & Migrations** | Drizzle ORM / Drizzle Kit | `^0.45.4` / `^0.31.11` | Typed PostgreSQL schema definitions, query builder, transactions, and SQL migrations. |
| **Authentication** | Firebase Auth (`firebase`) & Firebase Admin (`firebase-admin`) | `^13.5.1` / `^14.7.0` | Google OAuth sign-in on client and cryptographic ID token verification on backend. |
| **Blockchain SDK** | `ethers` (v6) | `^6.17.0` | EIP-55 address validation, MetaMask `BrowserProvider`, ERC-20 `balanceOf`/`transfer`, JSON-RPC receipt & log verification. |
| **Smart Contract** | Solidity | `^0.8.20` | Reference gateway contract (`smart-contracts/contracts/WeyvoraPaymentGateway.sol`). |
| **Environment Config** | `dotenv` | `^17.2.3` | Loads `.env` variables in backend and Drizzle CLI scripts. |
| **Testing** | Node.js Test Runner (`node:test`, `node:assert/strict`) via `tsx` | Built-in | Automated unit tests for currency math, rules, routing, checksums, token registry, balance reads, and verification guards. |
| **Unused Dependency** | `@google/genai` | `^2.4.0` | Listed in root `package.json`, but currently not imported or used in application code. |

---

## 5. System Architecture

WEYVORA runs as an npm workspaces monorepo (`frontend` and `backend`) served from a single Express entrypoint (`backend/server.ts`). In development, Express mounts Vite middleware for `frontend/`; in production (including Render), Express serves the compiled static assets from `frontend/dist` with an SPA fallback for client routes such as `/pay/:id` and `/dashboard`.

```mermaid
flowchart LR
    subgraph Client["Browser / MetaMask Mobile"]
        UI["React 19 SPA<br/>(Landing · Dashboard · Checkout)"]
        MM["MetaMask Wallet<br/>(ethers BrowserProvider)"]
        FB_Client["Firebase Web SDK<br/>(Google Sign-In)"]
    end

    subgraph Server["Node.js / Express Server (backend/server.ts)"]
        AUTH["Firebase Admin Middleware<br/>(requireAuth)"]
        API["REST API Controllers<br/>(/api/* — 21 routes)"]
        SSE["SSE Broadcaster<br/>(GET /api/events)"]
        VER["Blockchain Verifier<br/>(ethers JsonRpcProvider)"]
        DB_INIT["Auto-Migration & Seed<br/>(initDatabase.ts)"]
    end

    subgraph External["External Services & Storage"]
        PG[("PostgreSQL Database<br/>(8 Drizzle ORM Tables)")]
        FB_Admin["Google / Firebase Auth<br/>Token Verification"]
        RPC["EVM JSON-RPC Nodes<br/>(Sepolia · Mainnet)"]
    end

    UI <-->|"Google OAuth Popup/Redirect"| FB_Client
    FB_Client -.->|"Bearer ID Token"| AUTH
    AUTH <-->|"verifyIdToken()"| FB_Admin

    UI -->|"HTTPS JSON API"| API
    UI <--|"SSE sync events"| SSE
    API --> AUTH
    API --> VER
    API <-->|"Drizzle ORM (pg Pool)"| PG
    DB_INIT -->|"Idempotent SQL Migrations"| PG

    UI <-->|"eth_requestAccounts / transfer / sendTransaction"| MM
    MM <-->|"Signed Tx Broadcast"| RPC
    VER <-->|"getNetwork / getTransactionReceipt / logs"| RPC
```

### Key Architectural Characteristics

- **Single-Origin Production Hosting:** Serving `frontend/dist` and `/api/*` from the same Express server avoids cookie/CORS complexity and enables direct SPA routing on `/pay/:invoiceId`.
- **Automatic Idempotent Schema Bootstrap:** Before listening on `PORT`, `backend/server.ts` executes `initializeDatabase({ seedDefaults: true })`, applying `drizzle/0000_initial_schema.sql` and `drizzle/0001_multi_stablecoin_registry.sql` safely with `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
- **Mode Isolation (`demo` vs. `sepolia`):** Every operational table carries a `mode` column (`'demo'` or `'sepolia'`). Simulated payments are explicitly blocked from settling `'sepolia'` / `'blockchain'` invoices.
- **Direct-to-Merchant Settlement:** Checkout payments execute direct ERC-20 `transfer()` or native ETH `sendTransaction()` from the customer's wallet straight to the merchant's `settlementAddress`. The server never holds customer or merchant private keys.

---

## 6. Application Workflow

### End-to-End Blockchain Invoice Payment Sequence

```mermaid
sequenceDiagram
    actor Merchant
    participant Dash as Merchant Dashboard
    participant API as Express Backend
    participant DB as PostgreSQL
    actor Customer
    participant Checkout as Customer Checkout (/pay/:id)
    participant Wallet as MetaMask
    participant RPC as EVM JSON-RPC

    Merchant->>Dash: Sign in with Google & configure vault address
    Dash->>API: GET /api/auth/me (Bearer Firebase ID token)
    API->>DB: Upsert user & bind/fetch mode merchant_profile
    API-->>Dash: Session + registered profile

    Merchant->>Dash: Create invoice (network, tokenId, amount, customer)
    Dash->>API: POST /api/invoices (Bearer token)
    API->>API: Validate network, verified token, EIP-55 vault address
    API->>DB: Transaction: insert invoice + upsert customer + notification
    API-->>Dash: 201 Created (authoritative invoice)
    API-->>Dash: SSE event: sync

    Merchant->>Customer: Share /pay/INV-2001
    Customer->>Checkout: Open /pay/INV-2001
    Checkout->>API: GET /api/invoices/INV-2001
    API->>DB: Fetch invoice + merchant profile
    API-->>Checkout: Invoice details

    Customer->>Checkout: Connect MetaMask
    Checkout->>Wallet: Request accounts & chainId
    Checkout->>RPC: Scan balances per exact (chainId, contractAddress)
    Customer->>Checkout: Confirm payment (or select accepted alternative)
    Checkout->>Wallet: ERC-20 transfer(recipient, units) or ETH sendTransaction
    Wallet->>RPC: Broadcast signed transaction
    RPC-->>Checkout: Confirmed txHash

    Checkout->>API: POST /api/invoices/INV-2001/pay { transactionHash, payerAddress }
    API->>DB: Check replay (txHash unused) & invoice unpaid
    API->>RPC: Verify chainId, receipt status=1, Transfer logs / ETH value
    RPC-->>API: Verified receipt + blockNumber + confirmations
    API->>DB: Atomic settle: insert transaction, mark invoice paid, update customer, notify
    API-->>Checkout: 200 OK (settled invoice + verification)
    API-->>Dash: SSE event: sync
```

---

## 7. Stablecoin and Blockchain Integration

### Supported Networks

Defined in both `backend/src/config/tokenRegistry.ts` and `frontend/src/config/tokenRegistry.ts`:

| Network | Chain ID | Hex Chain ID | Type | Default Enabled | Explorer | Public Fallback RPCs |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Ethereum Sepolia Testnet** | `11155111` | `0xaa36a7` | Testnet | Yes | `https://sepolia.etherscan.io` | `ethereum-sepolia-rpc.publicnode.com`, `rpc.sepolia.org`, `1rpc.io/sepolia` |
| **Ethereum Mainnet** | `1` | `0x1` | Production (real funds) | No | `https://etherscan.io` | `ethereum-rpc.publicnode.com`, `eth.llamarpc.com` |

> **Testnet vs. Mainnet:** By default, WEYVORA enables **Ethereum Sepolia Testnet** (`defaultEnabled: true`). Ethereum Mainnet entries are included in the registry for strict chain separation and future production opt-in, **not** enabled by default. Do not send real Mainnet funds unless you have independently audited and hardened your deployment (see [Sections 17 & 20](#17-security-considerations)).

### Verified Token Registry

Every built-in token is keyed uniquely by `(chainId, contractAddress)`:

| Registry ID | Network | Symbol | On-Chain Symbol | Display Name | Contract Address | Decimals | Type | Verification Status | Default for Symbol |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `sepolia:usdt-tether` | Sepolia (`11155111`) | `USDT` | `USD₮` | Tether USD (Sepolia USD₮) | `0xd077A400968890Eacc75cdc901F0356c943e4fDb` | `6` | `erc20` | `testnet_approved` | Yes |
| `sepolia:usdt-aave` | Sepolia (`11155111`) | `USDT` | `USDT` | USDT (Aave Sepolia Test Mock) | `0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0` | `6` | `erc20` | `approved_mock` | No |
| `sepolia:usdc-circle` | Sepolia (`11155111`) | `USDC` | `USDC` | USD Coin (Circle Sepolia) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | `6` | `erc20` | `testnet_approved` | Yes |
| `sepolia:dai-aave` | Sepolia (`11155111`) | `DAI` | `DAI` | DAI (Aave Sepolia Test Mock) | `0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357` | `18` | `erc20` | `approved_mock` | Yes |
| `sepolia:eth-native` | Sepolia (`11155111`) | `ETH` | `ETH` | Sepolia ETH (Native) | `0x0000000000000000000000000000000000000000` | `18` | `native` | `testnet_approved` | Yes |
| `mainnet:usdc-official` | Mainnet (`1`) | `USDC` | `USDC` | USD Coin (Official Mainnet) | `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48` | `6` | `erc20` | `official_mainnet` | Yes |
| `mainnet:usdt-official` | Mainnet (`1`) | `USDT` | `USDT` | Tether USD (Official Mainnet) | `0xdAC17F958D2ee523a2206206994597C13D831ec7` | `6` | `erc20` | `official_mainnet` | Yes |
| `mainnet:dai-official` | Mainnet (`1`) | `DAI` | `DAI` | Dai Stablecoin (Official Mainnet) | `0x6B175474E89094C44Da98b954EedeAC495271d0F` | `18` | `erc20` | `official_mainnet` | Yes |
| `mainnet:eth-native` | Mainnet (`1`) | `ETH` | `ETH` | Ethereum ETH (Native Mainnet) | `0x0000000000000000000000000000000000000000` | `18` | `native` | `official_mainnet` | Yes |

### Why Two Sepolia `USDT` Contracts Exist

WEYVORA explicitly distinguishes:
- **`sepolia:usdt-tether` (`0xd077A400968890Eacc75cdc901F0356c943e4fDb`)** — Sepolia Tether USD₮ deployment (default for `USDT`).
- **`sepolia:usdt-aave` (`0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0`)** — Aave V3 Sepolia faucet mock `USDT`.

Both display as `USDT` inside wallets, yet their balances are stored on separate smart contracts. During checkout, `matchWalletBalancesToInvoice` scans all registry/custom contracts on the invoice's chain and warns the customer if they hold a different contract sharing the same symbol, preventing confusing balance failures.

### Custom ERC-20 Token Verification

Merchants can add custom ERC-20 tokens in Business Settings. The backend verifies each contract on-chain (`POST /api/tokens/verify`) and re-verifies on profile save (`PUT /api/profile`) using:
- `provider.getCode(address)` to confirm deployed contract bytecode exists.
- ERC-20 calls: `name()`, `symbol()`, `decimals()`, and `balanceOf(ZeroAddress)`.
- Strict EIP-55 address normalization.

### Address Checksum Validation (ethers.js v6)

Implemented in `backend/src/config/blockchain.ts` and `frontend/src/utils/address.ts`:
- Trims whitespace and checks `/^0x[0-9a-fA-F]{40}$/`.
- Accepts valid all-lowercase or all-uppercase hex addresses and normalizes them to canonical EIP-55 checksum casing via `ethers.getAddress()`.
- Validates mixed-case addresses strictly; invalid mixed-case checksums are **rejected** with a descriptive error instead of silently rewritten.
- Rejects `0x0000000000000000000000000000000000000000` unless `allowZero: true` (used exclusively for native `ETH`).

### Server-Side On-Chain Verification Rules

Implemented in `backend/src/services/blockchainVerifier.ts`:
1. Validates transaction hash format (`/^0x[0-9a-fA-F]{64}$/`).
2. Validates target network (`chainId`), recipient address, token address, and decimal precision.
3. Confirms the connected RPC node's `chainId` matches `expectedChainId`.
4. Polls `provider.getTransactionReceipt(txHash)` up to 4 retries (1.5s interval) across fallback RPC URLs.
5. Rejects pending transactions (`pending`) and reverted receipts (`receipt.status === 0`).
6. For **native ETH**, checks `tx.to === expectedRecipient` and `tx.value >= expectedUnits`.
7. For **ERC-20 tokens**, sums `Transfer(address,address,uint256)` log values where `log.address === expectedTokenAddress` and `topic[2]` matches `expectedRecipient`, requiring total `>= expectedUnits`.
8. Computes `confirmations = max(1, currentBlock - receipt.blockNumber + 1)` and returns `verified: true` at `>= 1` confirmation.

---

## 8. Smart Contracts

### `smart-contracts/contracts/WeyvoraPaymentGateway.sol`

- **License Header:** `SPDX-License-Identifier: MIT`
- **Compiler:** `pragma solidity ^0.8.20;`
- **Reference ABI & Export:** Mirrored in `frontend/src/contracts/WeyvoraPaymentGateway.ts` (including a placeholder/reference address `DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS = '0x83B38B74431e779aF3210b37C63c467B92A27F11'`).

| Element | Signature / Type | Description |
| :--- | :--- | :--- |
| `owner` | `address public immutable` | Set to deployer in constructor; gates `onlyOwner`. |
| `invoices` | `mapping(bytes32 => InvoiceRecord)` | Maps unique invoice hash to merchant, token, amount, status, timestamp, payer, and refundedAmount. |
| `supportedTokens` | `mapping(address => bool)` | Declared whitelist mapping (note: no setter function is implemented in the contract yet). |
| `nonReentrant` | modifier | Custom `_status` reentrancy guard (`1` = not entered, `2` = entered). |
| `registerInvoice` | `(bytes32 invoiceHash, address merchant, address tokenAddress, uint256 amount) external onlyOwner` | Registers an unpaid invoice on-chain with duplicate protection. |
| `settleInvoice` | `(bytes32 invoiceHash) external payable nonReentrant` | Marks invoice `Confirmed` before external call, settles native ETH or ERC-20 `transferFrom`, emits `PaymentSettled`. |
| `refundPayment` | `(bytes32 invoiceHash, uint256 refundAmount, string calldata reason) external nonReentrant` | Merchant/owner-authorized partial or full refund with over-refund prevention, emits `RefundIssued`. |
| Events | `InvoiceRegistered`, `PaymentSettled`, `RefundIssued`, `TokenWhitelisted` | Emitted on registration, settlement, and refund lifecycle actions. |

> **Important Integration Note:** In the current implemented checkout flow (`frontend/src/services/walletService.ts`), customer payments use **direct ERC-20 `transfer()` or native ETH `sendTransaction()`** straight to the merchant's `settlementAddress`. They do **not** call `WeyvoraPaymentGateway.settleInvoice()`. The Solidity contract is provided as a standalone reference contract viewable/copyable from Developer Settings and deployable via [Remix IDE](https://remix.ethereum.org). Also note that while `supportedTokens` and `TokenWhitelisted` are declared in `WeyvoraPaymentGateway.sol`, no `whitelistToken()` function is implemented in the contract yet, and `settleInvoice()` does not enforce the whitelist mapping.

---

## 9. Backend Documentation

### Entrypoint (`backend/server.ts`)

1. Loads `.env` via `dotenv/config`.
2. Calls `initializeDatabase({ seedDefaults: true })` to verify connectivity, execute idempotent SQL migrations, and seed initial `demo` / `sepolia` profiles if empty.
3. Configures Express with `trust proxy = 1`, `express.json({ limit: '1mb' })`, CORS (`backend/src/config/cors.ts`), request logging, and `Cache-Control: no-store` headers (excluding `/events` SSE streams).
4. Registers a 25-second SSE heartbeat (`sendSsePing`).
5. Mounts all API routes under `/api` (`createApiRouter`).
6. Registers `/api` 404 JSON fallback and global error handler.
7. Serves frontend:
   - **Development** (`NODE_ENV !== 'production' && RENDER !== 'true'`): mounts Vite middleware pointing at `frontend/`.
   - **Production / Render**: serves static files from `frontend/dist` with SPA fallback (`* -> index.html`).
8. Listens on `0.0.0.0:${PORT || 3000}`.

### Middleware & Services

| Module | File | Responsibility |
| :--- | :--- | :--- |
| **CORS Config** | `backend/src/config/cors.ts` | Builds allowed origins from `ALLOWED_ORIGINS`, `CORS_ORIGIN`, `APP_URL`, `RENDER_EXTERNAL_URL`, localhost in non-production, and any `https://*.onrender.com` origin. |
| **Firebase Admin** | `backend/src/config/firebaseAdmin.ts` | Initializes `firebase-admin` using `projectId` from `firebase-applet-config.json`. |
| **Auth Middleware** | `backend/src/middleware/auth.ts` | `requireAuth` extracts `Authorization: Bearer <token>`, verifies via `adminAuth.verifyIdToken()`, attaches `req.user`, returns `401` on missing/invalid tokens. |
| **API Middleware** | `backend/src/middleware/apiMiddleware.ts` | CORS headers, request logging, no-cache headers, `/api` 404 handler, and JSON error handler. |
| **SSE Service** | `backend/src/services/sseService.ts` | Maintains connected SSE clients (`GET /api/events`), sends 25s heartbeats, and broadcasts `sync` events `{ type: 'sync', mode, invoiceId, timestamp }`. |
| **Blockchain Verifier** | `backend/src/services/blockchainVerifier.ts` | Server-side EVM transaction verification via `ethers.JsonRpcProvider` with fallback public RPCs. |
| **Ledger Store** | `backend/database/schema/ledgerStore.ts` | All Drizzle ORM CRUD operations, atomic DB transactions, mode seeding, ID allocation (`INV-*`, `PLK-*`), replay checks, and friendly PostgreSQL error wrapping (`42P01`, `42703`, `23505`, `23503`, `22P02`, `28P01`, connection errors). |

---

## 10. Database Documentation

WEYVORA uses **PostgreSQL** with **Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`).

### Connection Resolution Priority (`src/db/index.ts`)

1. `DATABASE_URL` (standard connection URI, e.g., Render PostgreSQL).
2. `SQL_HOST` with `SQL_PORT` (default `5432`), `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (supports Cloud SQL Unix socket paths when host starts with `/`).
3. `PGHOST` with `PGPORT` (default `5432`), `PGUSER`, `PGPASSWORD`, `PGDATABASE`.

SSL is auto-enabled for managed hosts matching `.render.com`, `.neon.tech`, `.supabase.`, `.amazonaws.com`, `.azure.com`, or `.railway.app`, and can be explicitly overridden via `DB_SSL` or `PGSSLMODE`.

### Schema Overview (8 Tables)

Migrations reside in `drizzle/0000_initial_schema.sql` and `drizzle/0001_multi_stablecoin_registry.sql`.

| Table | Primary Key | Foreign Keys / Unique | Key Columns & Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `id` (`serial`) | `uid` (`unique`) | Authenticated Google/Firebase users: `uid`, `email`, `created_at`. |
| `merchant_profiles` | `id` (`text`) | `owner_uid` → `users.uid` (`ON DELETE SET NULL`) | Workspace merchant profile per `mode` (`demo` / `sepolia`): `name`, `email`, `category`, `display_currency`, `preferred_token`, `settlement_address`, `accepted_chain_ids_json`, `accepted_token_ids_json`, `custom_tokens_json`, `default_chain_id`, `default_token_id`, `testnet_mode`, `created_at`. |
| `customers` | `id` (`text`) | — | Customer directory scoped by `mode`: `name`, `email`, `company`, `total_invoiced`, `total_paid`, `outstanding`, `invoice_count`, `created_at`. |
| `invoices` | `id` (`text`) | `business_id` → `merchant_profiles.id` (`RESTRICT`); `customer_id` → `customers.id` (`RESTRICT`) | Invoices (`INV-*`): `mode`, `merchant_name`, `recipient_address`, `customer_name`, `customer_email`, `description`, `amount`, `token_symbol`, `token_address`, `token_id`, `token_decimals`, `token_verification_status`, `accepted_token_ids_json`, `chain_id`, `network`, `status`, `line_items_json`, `notes`, `due_date`, `created_at`, `paid_at`, `payment_hash`, `payment_mode`. |
| `payment_links` | `id` (`text`) | — | Reusable links (`PLK-*`): `mode`, `title`, `description`, `amount`, `allow_custom_amount`, `token_symbol`, `invoice_id`, `customer_id`, `expires_at`, `is_active`, `times_used`, `total_collected`, `created_at`. |
| `transactions` | `id` (`text`) | Intentionally **no FK** on `invoice_id` so both `INV-*` and `PLK-*` references can be stored | Confirmed payments: `mode`, `invoice_id`, `customer_name`, `amount`, `token_symbol`, `token_address`, `payer_address`, `recipient_address`, `chain_id`, `transaction_hash`, `status`, `payment_mode`, `submitted_at`, `confirmed_at`, `block_number`, `refunded_amount`. |
| `refunds` | `id` (`text`) | `payment_id` → `transactions.id` (`RESTRICT`) | Full/partial refunds: `mode`, `invoice_id`, `amount`, `token_symbol`, `reason`, `status`, `transaction_hash`, `payment_mode`, `requested_at`, `completed_at`. |
| `notifications` | `id` (`text`) | — | Activity feed items (latest 30 loaded per mode): `mode`, `title`, `message`, `timestamp`, `read`, `type`. |

### Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ merchant_profiles : "owner_uid (SET NULL)"
    merchant_profiles ||--o{ invoices : "business_id (RESTRICT)"
    customers ||--o{ invoices : "customer_id (RESTRICT)"
    transactions ||--o{ refunds : "payment_id (RESTRICT)"
    invoices ||--o{ transactions : "invoice_id (logical)"
    payment_links ||--o{ transactions : "invoice_id=PLK-* (logical)"

    users {
        serial id PK
        text uid UK
        text email
        timestamp created_at
    }
    merchant_profiles {
        text id PK
        text mode
        text owner_uid FK
        text name
        text settlement_address
        jsonb accepted_chain_ids_json
        jsonb accepted_token_ids_json
        jsonb custom_tokens_json
    }
    customers {
        text id PK
        text mode
        text name
        text email
        double total_invoiced
        double total_paid
        double outstanding
    }
    invoices {
        text id PK
        text mode
        text business_id FK
        text customer_id FK
        double amount
        text token_symbol
        text token_address
        int chain_id
        text status
        text payment_hash
    }
    payment_links {
        text id PK
        text mode
        text title
        double amount
        bool allow_custom_amount
        bool is_active
        int times_used
    }
    transactions {
        text id PK
        text mode
        text invoice_id
        double amount
        text transaction_hash
        text status
        double refunded_amount
    }
    refunds {
        text id PK
        text mode
        text payment_id FK
        double amount
        text status
    }
    notifications {
        text id PK
        text mode
        text title
        bool read
        text type
    }
```

### Seeding Behavior

- **`demo` mode:** Seeded on initial startup with 1 sample merchant profile (`biz-weyvora-01`), 4 customers, 4 invoices (`INV-1001`–`INV-1004`), 3 payment links (`PLK-9001`–`PLK-9003`), 2 confirmed transactions, 1 partial refund, and 2 notifications.
- **`sepolia` mode:** Seeded with an empty operational ledger and a default merchant profile (`biz-sepolia-01`) with `testnetMode: true`.

---

## 11. API Documentation

Base URL: `https://<host>/api` (same-origin by default, or `VITE_API_BASE_URL` when decoupled).

Authentication header for protected routes:

```http
Authorization: Bearer <FIREBASE_ID_TOKEN>
```

### Complete Endpoint Reference (21 Endpoints)

#### Public Endpoints (7)

| Method | Path | Purpose | Query / Body | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Server-Sent Events stream for real-time workspace sync | — | `text/event-stream` (`sync` & heartbeat comments) | — |
| `GET` | `/api/health` | Database connectivity, schema readiness, and CORS diagnostic | — | `200` `{ status, persistence, database, tablesReady, missingTables, corsAllowedOrigins, timestamp }` | `503` (DB unreachable or missing tables) |
| `GET` | `/api/tokens/registry` | Fetch built-in supported networks and verified token registry | — | `200` `{ networks: NetworkDefinition[], tokens: RegistryToken[] }` | — |
| `GET` | `/api/invoices/:id` | Lookup invoice + merchant settlement profile for public checkout | Query: `?mode=sepolia\|demo` (optional) | `200` `{ invoice, merchantProfile, mode }` | `400`, `404`, `500` |
| `POST` | `/api/invoices/:id/pay` | Verify transaction (on-chain for Sepolia/blockchain; simulated for demo) and settle invoice | `{ transactionHash, payerAddress?, executionMode?, selectedTokenId?, selectedTokenAddress? }` | `200` `{ ok: true, invoice, transaction, verification, mode }` | `400`, `403`, `404`, `409`, `500` |
| `GET` | `/api/payment-links/:id` | Lookup payment link + merchant profile for checkout | — | `200` `{ paymentLink, merchantProfile, mode }` | `400`, `404`, `500` |
| `POST` | `/api/transactions` | Record a payment link transaction (verifies on-chain in Sepolia/blockchain mode) | `{ mode?, transaction: PaymentRecord }` | `201` `PaymentRecord` (or `200` if idempotent duplicate for same ID) | `400`, `409`, `500` |

#### Authenticated Endpoints — Firebase ID Token Required (14)

| Method | Path | Purpose | Query / Body | Success Response | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/tokens/verify` | Verify a custom ERC-20 contract on-chain (`name`, `symbol`, `decimals`, bytecode) | `{ chainId: number, contractAddress: string }` | `200` `{ verified: true, alreadyInRegistry, token }` | `400`, `401`, `500` |
| `GET` | `/api/auth/me` | Retrieve/sync authenticated Google user and merchant registration state | Query: `?mode=sepolia\|demo` | `200` `{ authenticated: true, user: { uid, email, name? }, merchant: { registered, profile } }` | `401`, `500` |
| `POST` | `/api/auth/register-merchant` | Register or update merchant profile bound to authenticated Google user | `{ mode?, profile: Partial<BusinessProfile> }` | `200` `{ authenticated: true, user, merchant: { registered: true, profile } }` | `400`, `401`, `500` |
| `GET` | `/api/state` | Fetch complete workspace bucket for active mode | Query: `?mode=sepolia\|demo` | `200` `{ profile, customers, invoices, paymentLinks, transactions, refunds, notifications }` | `401`, `500` |
| `POST` | `/api/notifications/read` | Mark all notifications read for mode | `{ mode?: 'demo' \| 'sepolia' }` | `200` `{ ok: true }` | `401`, `500` |
| `POST` | `/api/reset-demo` | Clear and re-seed `demo` workspace bucket | — | `200` `{ ok: true }` | `401`, `500` |
| `POST` | `/api/clear-sepolia` | Clear operational records in `sepolia` mode (preserves merchant profile & `owner_uid`) | — | `200` `{ ok: true }` | `401`, `500` |
| `POST` | `/api/invoices` | Create new invoice (auto-creates customer if needed, validates token & vault address) | `{ mode?, invoice: Partial<Invoice>, customer?: Partial<Customer> }` | `201` `{ invoice, customer, merchantProfile, mode }` | `400`, `401`, `500` |
| `PATCH` | `/api/invoices/:id/status` | Update non-paid invoice status (blocks setting `paid` directly) | `{ status: InvoiceStatus, businessId?, mode? }` | `200` `{ ok: true, invoice, mode }` | `400`, `401`, `403`, `404`, `409`, `500` |
| `PUT` | `/api/profile` | Update merchant profile, settlement address, accepted chains/tokens, custom tokens | `{ mode?, updates: Partial<BusinessProfile> }` | `200` `BusinessProfile` | `400`, `401`, `500` |
| `POST` | `/api/customers` | Create customer (or return existing match by email/ID in same mode) | `{ mode?, customer: Customer }` | `201` `Customer` (or `200` if existing) | `400`, `401`, `500` |
| `POST` | `/api/payment-links` | Create a new reusable payment link | `{ mode?, paymentLink: PaymentLink }` | `201` `PaymentLink` | `400`, `401`, `500` |
| `PATCH` | `/api/payment-links/:id/toggle` | Toggle `isActive` boolean on a payment link | `{ mode? }` | `200` `PaymentLink` | `401`, `404`, `500` |
| `POST` | `/api/refunds` | Record a partial or full refund against a confirmed payment | `{ refund: RefundRecord }` | `201` `RefundRecord` | `400`, `401`, `404`, `500` |

### Example Requests & Responses

#### Create Invoice (`POST /api/invoices`)

```json
{
  "mode": "sepolia",
  "invoice": {
    "customerName": "Elena Rostova",
    "customerEmail": "elena@example.com",
    "description": "Cloud Infrastructure Retainer",
    "amount": 250,
    "chainId": 11155111,
    "tokenId": "sepolia:usdt-tether",
    "acceptedTokenIds": ["sepolia:usdt-tether", "sepolia:usdc-circle"],
    "dueDate": "2026-12-31",
    "lineItems": [
      { "id": "item-1", "description": "Monthly Retainer", "quantity": 1, "unitPrice": 250, "total": 250 }
    ]
  }
}
```

#### Settle Invoice (`POST /api/invoices/INV-2001/pay`)

```json
{
  "transactionHash": "0x8f2a1b9c3e4d5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01",
  "payerAddress": "0x4a8128362b535b47d1495945f348f3eC68f2312b",
  "executionMode": "blockchain",
  "selectedTokenId": "sepolia:usdt-tether"
}
```

#### Example Health Response (`GET /api/health`)

```json
{
  "status": "ok",
  "persistence": "postgresql",
  "database": "connected",
  "tablesReady": true,
  "missingTables": [],
  "corsAllowedOrigins": ["https://weyvora.onrender.com"],
  "timestamp": "2026-12-19T11:00:00.000Z"
}
```

---

## 12. Project Folder Structure

```text
.
├── backend/                              # Express API server & PostgreSQL ledger logic
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── initDatabase.ts           # Automatic idempotent SQL migration runner & schema inspector
│   │   │   ├── initialSeed.ts            # Demo seed data & empty Sepolia default profile
│   │   │   └── runInit.ts                # Standalone CLI initializer (npm run db:init)
│   │   ├── models/
│   │   │   └── ledgerTypes.ts            # Shared backend domain TypeScript types
│   │   └── schema/
│   │       └── ledgerStore.ts            # Drizzle ORM repository, transactions & error wrapper
│   ├── src/
│   │   ├── config/
│   │   │   ├── blockchain.ts             # Sepolia config & EIP-55 address validator
│   │   │   ├── cors.ts                   # Dynamic CORS allowlist
│   │   │   ├── firebaseAdmin.ts          # Firebase Admin SDK setup
│   │   │   └── tokenRegistry.ts          # Verified token registry & on-chain ERC-20 verifier
│   │   ├── controllers/
│   │   │   ├── authController.ts         # /auth/me, /auth/register-merchant
│   │   │   ├── healthController.ts       # /health, /state, /notifications/read, /reset-demo, /clear-sepolia
│   │   │   ├── invoiceController.ts      # /invoices, /invoices/:id, /invoices/:id/pay, /status
│   │   │   ├── paymentController.ts      # /profile, /customers, /payment-links, /transactions
│   │   │   ├── refundController.ts       # /refunds
│   │   │   └── tokenController.ts        # /tokens/registry, /tokens/verify
│   │   ├── middleware/
│   │   │   ├── apiMiddleware.ts          # CORS, logging, no-cache, 404, error handler
│   │   │   └── auth.ts                   # Firebase Bearer ID token verification (requireAuth)
│   │   ├── routes/
│   │   │   └── apiRoutes.ts              # Mounts all 21 API routes
│   │   └── services/
│   │       ├── blockchainVerifier.ts     # ethers.js v6 receipt & Transfer log verifier
│   │       └── sseService.ts             # SSE client pool, heartbeat & sync broadcasts
│   ├── package.json
│   ├── server.ts                         # Main Express entrypoint (+ Vite dev / static prod serving)
│   └── tsconfig.json
├── drizzle/                              # Versioned PostgreSQL SQL migrations
│   ├── 0000_initial_schema.sql           # Core 8-table schema
│   └── 0001_multi_stablecoin_registry.sql# Multi-stablecoin & network-aware columns
├── frontend/                             # React 19 + Vite 8 + Tailwind CSS 4 SPA
│   ├── index.html                        # HTML entrypoint & metadata
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/AuthModal.tsx        # Google Sign-In & merchant onboarding modal
│   │   │   ├── brand/WeyvoraLogo.tsx
│   │   │   ├── checkout/CustomerCheckoutPage.tsx
│   │   │   ├── common/                   # Modal, NotificationToast, StatusBadge
│   │   │   ├── dashboard/                # Overview, Invoices, PaymentLinks, Customers,
│   │   │   │                             # Transactions, Refunds, Analytics, BusinessSettings,
│   │   │   │                             # DeveloperSettings, DashboardLayout
│   │   │   └── website/                  # Hero, Capabilities, HowItWorks, DeveloperSection,
│   │   │                                 # WebsiteNav, WebsiteFooter
│   │   ├── config/
│   │   │   ├── api.ts                    # VITE_API_BASE_URL normalization & apiUrl helper
│   │   │   └── tokenRegistry.ts          # Client registry helpers & balance matching engine
│   │   ├── contracts/
│   │   │   └── WeyvoraPaymentGateway.ts  # Exported Solidity source, ABI & reference address
│   │   ├── lib/
│   │   │   └── firebase.ts               # Firebase Web Auth, persistence & authFetch helper
│   │   ├── services/
│   │   │   ├── csvExport.ts              # CSV exporters (invoices, txs, refunds, customers)
│   │   │   ├── defaultData.ts            # Client defaults & SUPPORTED_TOKENS list
│   │   │   ├── invoiceRules.ts           # Invoice status transitions & line-item math
│   │   │   ├── refundRules.ts            # Refund eligibility & max-refundable checks
│   │   │   ├── storage.ts                # Workspace store, API client, SSE listener
│   │   │   ├── verificationService.ts    # Client-side RPC verification helper
│   │   │   └── walletService.ts          # MetaMask wrapper, balance scans, transfer execution
│   │   ├── types/index.ts
│   │   ├── utils/
│   │   │   ├── address.ts                # EIP-55 validator & normalizer
│   │   │   ├── currency.ts               # Token unit scaling & formatting
│   │   │   ├── routing.ts                # /pay/:id & legacy URL parser/builders
│   │   │   └── rules.test.ts             # 20 automated unit tests (node:test)
│   │   ├── App.tsx
│   │   ├── index.css                     # Tailwind CSS 4 import & Glassmorphism theme
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── smart-contracts/
│   ├── README.md
│   └── contracts/WeyvoraPaymentGateway.sol
├── src/db/                               # Shared Drizzle ORM & pg connection layer
│   ├── drizzle.config.ts
│   ├── index.ts
│   └── schema.ts
├── .env.example                          # Placeholder environment variable template
├── bun.lock                              # Lockfile present in repository root
├── firebase-applet-config.json           # Firebase Web SDK project config
├── metadata.json                         # App name & description metadata
├── package.json                          # Root npm workspaces manifest & scripts
└── README.md
```

---

## 13. Installation and Local Setup

### Prerequisites

- **Node.js**: Recommended `v22.6+` (or `v24+`) if executing `.ts` files directly via `npm start` / `npm run db:init`. For development (`npm run dev`), `tsx` executes TypeScript on Node 20+.
- **npm**: Compatible with workspaces (no `--force` or `--legacy-peer-deps` required).
- **PostgreSQL**: Local PostgreSQL instance (`14+`) or hosted PostgreSQL database (Render, Neon, Supabase, Cloud SQL).
- **Firebase Project**: With **Google Authentication** enabled (matching `firebase-applet-config.json`).
- **MetaMask Wallet** (browser extension or mobile app) funded with Sepolia test tokens for live testnet testing.

### Step-by-Step Setup

1. **Install dependencies** from the repository root:

   ```bash
   npm install
   ```

2. **Configure environment variables**:

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and configure your PostgreSQL connection string (`DATABASE_URL` or `SQL_*` / `PG*` variables).

3. **Initialize the PostgreSQL schema** (optional — the server also runs idempotent migrations automatically on startup):

   ```bash
   npm run db:init
   ```

   Or push Drizzle schema changes directly during development:

   ```bash
   npm run db:push
   ```

4. **Start the development server**:

   ```bash
   npm run dev
   ```

   The server starts on `http://localhost:3000` with Express serving `/api/*` and Vite serving the React frontend with middleware.

5. **Verify health**:

   ```bash
   curl http://localhost:3000/api/health
   ```

   Confirm `"status": "ok"`, `"database": "connected"`, and `"tablesReady": true`.

---

## 14. Environment Variables

### Backend Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Yes* | — | Full PostgreSQL connection URI (`postgresql://user:pass@host:5432/dbname`). Takes highest priority. |
| `SQL_HOST` / `SQL_PORT` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB_NAME` | Alternative* | Port `5432` | Secondary PostgreSQL / Cloud SQL connection parameters (supports Unix socket paths). |
| `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` | Optional | — | Preferred over `SQL_USER` / `SQL_PASSWORD` when running `drizzle-kit` via `src/db/drizzle.config.ts`. |
| `PGHOST` / `PGPORT` / `PGUSER` / `PGPASSWORD` / `PGDATABASE` | Alternative* | Port `5432` | Standard libpq fallback connection parameters. |
| `DB_SSL` | Optional | Auto-detected | Set to `true`/`false` to override automatic TLS detection for managed Postgres hosts. |
| `PGSSLMODE` | Optional | — | Standard PostgreSQL SSL mode override (`require`, `disable`, etc.). |
| `DB_POOL_MAX` | Optional | `10` | Maximum PostgreSQL connection pool size (`pg.Pool`). |
| `PORT` | Optional | `3000` | TCP port Express listens on. |
| `NODE_ENV` | Optional | `development` | Set to `production` to serve built static assets from `frontend/dist` and tighten CORS localhost rules. |
| `RENDER` | Set by Render | — | When `'true'`, enables production static-serving mode even if `NODE_ENV` is unset. |
| `RENDER_EXTERNAL_URL` | Set by Render | — | Automatically added to the backend CORS allowlist. |
| `APP_URL` | Optional | — | Primary public application URL added to CORS allowlist. |
| `ALLOWED_ORIGINS` | Optional | — | Comma-separated extra origins permitted by CORS. |
| `CORS_ORIGIN` | Optional | — | Single or comma-separated origin override added to CORS allowlist. |
| `DISABLE_HMR` | Optional | — | Set to `'true'` to disable Vite HMR/file watching in containerized preview environments. |

\* Provide **one** of `DATABASE_URL`, `SQL_*`, or `PG*`.

### Frontend Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Optional | `""` (same-origin) | Explicit backend origin when hosting frontend separately from backend. In production builds, localhost values are automatically ignored. |

### Safe `.env.example` Template

```env
# PostgreSQL Connection (choose one method)
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
# DB_SSL=true
# DB_POOL_MAX=10

# Optional Cloud SQL / discrete PostgreSQL variables
# SQL_HOST="127.0.0.1"
# SQL_PORT=5432
# SQL_DB_NAME="weyvora"
# SQL_USER="postgres"
# SQL_PASSWORD="YOUR_PASSWORD"

# Server & CORS
PORT=3000
NODE_ENV=development
APP_URL="http://localhost:3000"
ALLOWED_ORIGINS=""

# Frontend API Override (leave empty for single-origin Express hosting)
VITE_API_BASE_URL=""
```

> **Note on Firebase Configuration:** `frontend/src/lib/firebase.ts` and `backend/src/config/firebaseAdmin.ts` read `firebase-applet-config.json` from the repository root (`projectId`, Web SDK client fields). Never commit service account private keys, database passwords, or secret tokens into `.env`, `README.md`, or source control.

---

## 15. Running the Application

### Root Workspace Scripts (`package.json`)

| Command | Action |
| :--- | :--- |
| `npm run dev` | Starts backend + Vite frontend middleware via `tsx backend/server.ts` on port `3000`. |
| `npm run build` | Builds production frontend bundle into `frontend/dist` (`npm --prefix frontend run build`). |
| `npm start` | Starts production server (`node backend/server.ts`). Requires a Node.js version supporting native `.ts` execution (e.g., Node 22.6+ / 24+). |
| `npm run lint` | Runs `tsc --noEmit` in both `frontend/` and `backend/`. |
| `npm test` | Runs automated unit tests (`tsx --test src/utils/rules.test.ts` inside `frontend/`). |
| `npm run db:init` | Runs standalone database schema initialization and seeding (`node backend/database/migrations/runInit.ts`). |
| `npm run db:push` | Pushes Drizzle schema (`drizzle-kit push --config=src/db/drizzle.config.ts`). |
| `npm run preview` | Previews built frontend bundle via Vite preview. |
| `npm run clean` | Removes `frontend/dist`, `dist`, and `server.js`. |

### Workspace-Specific Scripts

- **Frontend (`frontend/package.json`):** `dev` (`vite`), `build` (`vite build`), `preview`, `lint` (`tsc --noEmit`), `test` (`tsx --test src/utils/rules.test.ts`).
- **Backend (`backend/package.json`):** `dev` (`tsx server.ts`), `start` (`node server.ts`), `lint` (`tsc --noEmit`), `db:init` (`node database/migrations/runInit.ts`).

---

## 16. Deployment Guide

### Deploying on Render (Web Service + PostgreSQL)

WEYVORA is configured for single-service deployment on Render (live reference URL referenced in test suite: `https://weyvora.onrender.com/`).

1. **Provision Render PostgreSQL**
   - Create a PostgreSQL database in Render and copy the **Internal Database URL** (or External Database URL if connecting outside Render).
   - TLS is automatically enabled for `*.render.com` hostnames.

2. **Create Render Web Service**
   - Connect your Git repository.
   - **Runtime:** Node (ensure Node version supports running `backend/server.ts` natively, or adjust start command to `npx tsx backend/server.ts` if using an older Node release).
   - **Build Command:**
     ```bash
     npm install && npm run build
     ```
   - **Start Command:**
     ```bash
     npm start
     ```
   - **Health Check Path:** `/api/health`

3. **Set Required Environment Variables on Render**
   - `DATABASE_URL` = your Render PostgreSQL connection string
   - `NODE_ENV` = `production`
   - `APP_URL` = `https://weyvora.onrender.com` (or your custom domain)
   - `VITE_API_BASE_URL` = *(leave blank for same-origin hosting)*

4. **Authorized Domains in Firebase**
   - In Firebase Console → **Authentication → Settings → Authorized domains**, add your deployed hostname (e.g., `weyvora.onrender.com`) so Google Sign-In popups/redirects succeed in production.

5. **Database Initialization**
   - On boot, `backend/server.ts` runs `initializeDatabase({ seedDefaults: true })` automatically before accepting HTTP traffic. You can confirm readiness at `GET https://<your-app>/api/health`.

---

## 17. Security Considerations

### Currently Implemented Protections

- **Cryptographic Auth Token Verification:** All 14 merchant management endpoints require a valid Firebase ID token verified server-side via `firebase-admin`'s `verifyIdToken()`.
- **No Private Key Custody:** Customers sign transactions directly in MetaMask; WEYVORA never collects, stores, or transmits wallet private keys or seed phrases.
- **Authoritative Server-Side Verification:** Live invoices (`paymentMode: 'blockchain'` / `sepolia`) cannot be settled with `executionMode: 'demo'`, nor marked `paid` via `PATCH /api/invoices/:id/status`. Settlement requires verified on-chain receipt + log matching.
- **Transaction Replay Protection:** `isTxHashAlreadyUsedInDb` rejects any transaction hash already recorded in `transactions` or `invoices` (`HTTP 409`).
- **Strict EIP-55 Address Validation:** Prevents malformed or mistyped mixed-case wallet/contract addresses from entering settings or transaction construction.
- **Exact Contract-Scoped Verification:** `Transfer` event logs must originate from the invoice's exact `tokenAddress` (preventing spoofed tokens sharing the same symbol).
- **Parameterized Queries:** All database operations use Drizzle ORM parameterized statements (with SQL template parameterization).
- **Payload & Cache Guardrails:** `express.json({ limit: '1mb' })` caps JSON payload sizes; API responses send `Cache-Control: no-store`.
- **Immutable Paid Invoices & Refund Caps:** Paid invoices cannot be mutated (`HTTP 409`), and refunds cannot exceed `amount - refundedAmount`.

### Recommended Future Security Hardening

- **Per-Tenant Authorization (`owner_uid` Scoping):** Currently, `getModeBucket(mode)` and mutating endpoints operate on a shared mode bucket (`demo` or `sepolia`) rather than strictly filtering every row by `req.user.uid`. Before supporting multiple independent merchants on one database, enforce strict `owner_uid` scoping across all tables and endpoints.
- **Rate Limiting & Security Headers:** Add `express-rate-limit` (especially on public checkout/payment verification endpoints) and `helmet` headers (CSP, HSTS, X-Content-Type-Options).
- **Tighten Production CORS Allowlist:** `backend/src/config/cors.ts` currently accepts any `https://*.onrender.com` origin. Restrict this to your exact deployed origin(s) in production.
- **Higher Confirmation Thresholds:** Verification currently accepts `>= 1` confirmation; Mainnet deployments should wait for higher finality (e.g., `6–12+` confirmations).
- **Duplicate `transaction_hash` DB Constraint:** Add a unique case-insensitive database index (`LOWER(transaction_hash)`) to eliminate any race window between concurrent settlement requests.
- **Server-Side Payer Verification:** Confirm `tx.from` or `Transfer` event `topic[1]` matches expected payer metadata if payer attribution is required for compliance.
- **Smart Contract Audit:** If wiring `WeyvoraPaymentGateway.sol` into production checkout, add a `whitelistToken` owner setter, enforce `supportedTokens`, handle non-standard ERC-20 return values (e.g., Mainnet USDT using OpenZeppelin `SafeERC20`), and complete an external smart contract audit.
- **Dedicated Authenticated RPC Provider:** Replace free public RPC endpoints with keyed, rate-limit-resilient providers (Alchemy, Infura, QuickNode) stored exclusively in server-side env vars.

---

## 18. Error Handling and Troubleshooting

| Error / Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `relation "users" does not exist` (`SQLSTATE: 42P01`) | Database schema has not been initialized yet or migrations were skipped. | Run `npm run db:init` (or `npm run db:push`) and restart the server. Verify `GET /api/health` returns `"tablesReady": true`. |
| `Database schema is missing a required column` (`42703`) | Database is on an older migration before `0001_multi_stablecoin_registry.sql`. | Run `npm run db:init` and restart the server to apply idempotent `ALTER TABLE` updates. |
| `Please sign in with Google to access your merchant workspace.` | Auth session expired, missing popup/redirect completion, or unauthorized domain in Firebase Console. | Sign in again via Google; ensure your host (e.g., `localhost` or `weyvora.onrender.com`) is listed in Firebase Authorized Domains. |
| `bad address checksum` (`INVALID_ARGUMENT`) | Mixed-case Ethereum address contains wrong capitalization (e.g., typo in EIP-55 casing). | Re-copy the exact address from MetaMask or enter it in all-lowercase (WEYVORA normalizes valid lowercase addresses automatically). |
| `ERC20: transfer amount exceeds balance` / shortfall shown at checkout | Wallet holds a different contract with the same symbol (e.g., Aave mock `USDT` vs. Sepolia Tether `USD₮`). | Check the token contract address shown on the checkout page and either acquire the requested contract token or enable the alternative token on the invoice. |
| `Wrong network detected` | MetaMask is connected to a different chain (e.g., Mainnet `1` for a Sepolia `11155111` invoice). | Click the switch network prompt in checkout (`wallet_switchEthereumChain` / `wallet_addEthereumChain`). |
| `Database operation failed. Please try again later.` | PostgreSQL connection failure, SSL mismatch, or constraint error. | Check server logs prefixed with `[WEYVORA DB]`, verify `DATABASE_URL`, and toggle `DB_SSL=true` if required by your host. |
| `npm ERR! ERESOLVE` (esbuild / Vite peer conflict) | Mismatched `esbuild` version in workspace or stale lockfile. | Keep root `esbuild` aligned with Vite 8 (`^0.28.0`) and install normally with `npm install` (no `--force` / `--legacy-peer-deps`). |
| Public RPC verification timeout / pending receipt | Newly mined block not indexed yet or public RPC rate limit hit. | Wait a few seconds and retry verification; checkout falls back across multiple RPC URLs automatically. |
| `node backend/server.ts` syntax error on older Node | Local Node.js version does not support native `.ts` execution. | Upgrade to Node `22.6+`/`24+` or run with `npx tsx backend/server.ts`. |

---

## 19. Testing

### Automated Unit Tests

Run the test suite with:

```bash
npm test
```

Executes `tsx --test src/utils/rules.test.ts` inside `frontend/` (**20 automated tests** using `node:test` and `node:assert/strict`), covering:

- Token decimal scaling & formatting (`parseTokenUnits`, `formatTokenUnits`, `safeParseTokenUnits`, `formatDetectedBalance`)
- Hash truncation (`truncateHash`)
- Invoice lifecycle transition guards (`canTransitionInvoice`) & line-item totals (`calculateLineItemsTotal`)
- Refund eligibility, partial refunds, over-refund blocking, and unconfirmed payment rejection (`validateRefundEligibility`)
- Mode separation invariants and metric computation
- Route parsing & shareable URL construction (`/pay/:id`, `/pay/link/:id`, `/checkout/:id`, `?invoice=`)
- API base URL normalization (`normalizeApiBaseUrl`, `buildApiUrl`, blocking localhost in production builds)
- EIP-55 address validation (accepting lowercase & checksummed, rejecting bad mixed-case & malformed addresses)
- Payment calldata encoding for ERC-20 `transfer()` and native ETH payloads (`prepareSepoliaPaymentParams`)
- Multi-network resolution (`getNetworkByChainId`) & strict `(chainId, contractAddress)` token separation across Sepolia/Mainnet `USDT`, `USDC`, `DAI`, and `ETH`
- Real ERC-20 `balanceOf` & native `getBalance` decoding + RPC error handling (`readOnChainTokenBalances`)
- Wrong-network, same-symbol conflict, shortfall, and accepted-alternative matching (`matchWalletBalancesToInvoice`)
- Verification service guards against malformed hashes, unsupported chains, and bad checksum recipients (`verifyPayment`)

### Type Checking

```bash
npm run lint
```

Runs `tsc --noEmit` across both `frontend/` and `backend/`.

### Manual End-to-End Verification Checklist (Not Automated)

1. Confirm `GET /api/health` returns `200 OK` with `tablesReady: true`.
2. Sign in with Google on `/dashboard`, update business profile with a valid Sepolia settlement wallet address, reload the page, and confirm persistence from PostgreSQL.
3. Verify an invalid mixed-case address is blocked before saving in Business Settings.
4. Switch to **Sepolia** mode, create an invoice for `sepolia:usdt-tether` (`0xd077A400968890Eacc75cdc901F0356c943e4fDb`), and copy the `/pay/INV-*` link.
5. Open the link in MetaMask mobile or desktop browser, verify balance detection reflects real on-chain holdings, and verify wrong-network detection works if switched away from Sepolia.
6. Execute a real Sepolia transfer, confirm the backend verifies the receipt and transitions the invoice to `paid`, and confirm the merchant dashboard updates via SSE.
7. Confirm submitting the same transaction hash a second time is rejected (`HTTP 409`).
8. Export invoices/transactions/refunds/customers via CSV export and verify column contents.

---

## 20. Limitations

- **Shared Mode Bucket (No Full Multi-Tenant Isolation Yet):** Authenticated endpoints read and write against one shared `demo` or `sepolia` merchant profile and ledger bucket in PostgreSQL rather than isolating each Google user into a separate tenant partition.
- **Testnet-Default Operation:** Only Ethereum Sepolia (`11155111`) is enabled by default. Mainnet entries exist in the registry for separation, but the app has not been audited for high-value real-money production volume.
- **Simulated Developer Settings Features:** Inside **Dashboard → Developer Settings**, API keys (`pk_test_...` / `sk_test_...`), webhook test dispatch, and the RPC verification tab are simulated UI placeholders. Backend REST API key authentication, outbound HMAC-SHA256 webhooks, and a published SDK do not exist yet.
- **Smart Contract Not Wired Into Checkout:** `WeyvoraPaymentGateway.sol` is included as a reference contract; live checkout performs direct wallet-to-merchant ERC-20/ETH transfers rather than calling `settleInvoice()`. Additionally, the contract's `supportedTokens` mapping has no `whitelistToken` setter function.
- **Public RPC Dependency:** Both client and backend currently rely on public RPC URLs (e.g., `publicnode.com`, `rpc.sepolia.org`, `1rpc.io`), which can experience rate limits or latency spikes.
- **1-Confirmation Finality:** Backend verification marks transactions verified at `>= 1` confirmation, which is appropriate for Sepolia testing but lower than recommended Mainnet finality.
- **Single-Currency Display Conversion:** Display currency (`USD`, `EUR`, `GBP`, `CAD`) is stored in the profile without a live FX oracle converting token amounts dynamically.
- **No Automated Email Delivery:** Invoices and payment links are copied/shared manually; there is no SMTP or transactional email service integration.
- **Refund Execution Is Manual/Ledger-Tracked:** `POST /api/refunds` records refund entries and caps amounts in PostgreSQL; on-chain refund transfers from merchant to customer wallets are not enforced by backend receipt verification.
- **Unused Dependency:** `@google/genai` is listed in root `package.json` but not used anywhere in the application.
- **Runtime Requirement for `npm start`:** `npm start` and `npm run db:init` invoke `node` directly on `.ts` files, requiring a Node.js version with native TypeScript execution (or swapping to `tsx`).

---

## 21. Future Improvements

*(Planned enhancements — not yet implemented)*

- Enforce strict per-merchant multi-tenant isolation (`owner_uid` / `merchant_id` scoping) across all PostgreSQL tables and API queries.
- Replace simulated Developer Settings tabs with real hashed API keys, rate-limited REST authentication, real outbound HMAC-SHA256 webhooks with retries, and an official client/server SDK.
- Wire `WeyvoraPaymentGateway.sol` optionally into checkout for escrow/non-custodial invoice registration, add a `whitelistToken()` setter + `SafeERC20`, and complete an independent security audit.
- Add backend on-chain verification for `POST /api/refunds` and enforce configurable confirmation thresholds per chain (`1–2` for Sepolia, `6–12+` for Mainnet).
- Support additional EVM Layer-2 networks (e.g., Base, Arbitrum, Polygon, Optimism) in the Verified Token Registry.
- Configure keyed RPC providers via server-side environment variables with automatic failover and health metrics.
- Add automated email invoice delivery, PDF invoice generation, and live FX exchange rates.
- Expand automated testing to include backend API integration tests (against a test PostgreSQL DB) and Playwright end-to-end checkout tests.
- Add `express-rate-limit`, `helmet`, stricter production CORS rules, and a DB-level unique index on `LOWER(transaction_hash)`.

---

## 22. Contributing

Contributions that preserve WEYVORA's existing architecture and safety invariants are welcome.

1. Fork or branch from the repository (`git checkout -b feat/your-change`).
2. Keep changes focused and maintain clean separation between `frontend/`, `backend/`, `src/db/`, `drizzle/`, and `smart-contracts/`.
3. Never commit `.env` files, database passwords, service account keys, or private keys.
4. Run type checks and automated tests before submitting:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
5. Open a pull request describing the change, affected endpoints/tables, and how you tested it.

---

## 23. License

There is currently **no standalone `LICENSE` file** in the repository root.

Source file headers indicate:
- **Application source files (`frontend/`, `backend/`, `src/db/`):** `SPDX-License-Identifier: Apache-2.0`
- **Smart contract (`smart-contracts/contracts/WeyvoraPaymentGateway.sol`):** `SPDX-License-Identifier: MIT`

If you intend to distribute this project publicly, add a root `LICENSE` file matching your chosen licensing terms.

---

## 24. Acknowledgements

WEYVORA builds on open-source tools and public blockchain infrastructure:

- [React](https://react.dev/) & [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/) & [Lucide Icons](https://lucide.dev/) & [Motion](https://motion.dev/)
- [Express](https://expressjs.com/)
- [Drizzle ORM](https://orm.drizzle.team/) & [node-postgres (`pg`)](https://node-postgres.com/)
- [ethers.js v6](https://docs.ethers.org/v6/)
- [Firebase Authentication & Admin SDK](https://firebase.google.com/docs/auth)
- [MetaMask](https://metamask.io/) & [Ethereum Sepolia Testnet](https://sepolia.etherscan.io/)
- [Remix IDE](https://remix.ethereum.org/) for standalone Solidity compilation and testing
- Public EVM RPC endpoints (`publicnode.com`, `rpc.sepolia.org`, `1rpc.io`, `llamarpc.com`)

---

## 25. Contact and Project Links

- **Live Deployment (referenced in repository tests):** [https://weyvora.onrender.com/](https://weyvora.onrender.com/)
- **Health Check Endpoint:** `https://weyvora.onrender.com/api/health`
- **Smart Contract Source:** `smart-contracts/contracts/WeyvoraPaymentGateway.sol`
- **Smart Contract Guide:** `smart-contracts/README.md`
