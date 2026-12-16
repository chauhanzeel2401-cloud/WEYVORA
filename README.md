# WEYVORA

Ethereum-powered stablecoin payment infrastructure for businesses, organized into a clean three-tier architecture.

## Project Architecture

```
.
├── frontend/                  # React 19 + Vite + TypeScript + Tailwind CSS v4 client
│   ├── public/                # Static web assets
│   ├── src/
│   │   ├── components/        # Website, Auth, Merchant Dashboard, and Customer Checkout UI
│   │   ├── config/            # API base URL configuration
│   │   ├── contracts/         # Smart-contract ABI, Sepolia addresses, and source metadata
│   │   ├── services/          # Wallet, Sepolia verification, storage sync, and domain rules
│   │   ├── types/             # Frontend TypeScript interfaces
│   │   └── utils/             # Currency formatting, SPA routing, and unit tests
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── backend/                   # Node.js + Express REST API, SSE sync, and Sepolia verification
│   ├── database/
│   │   ├── migrations/        # Initial Demo & empty Sepolia ledger seed builders
│   │   ├── models/            # Ledger entity & database TypeScript interfaces
│   │   └── schema/            # Atomic JSON ledger store and ID allocators
│   ├── src/
│   │   ├── config/            # Blockchain network/token config and CORS rules
│   │   ├── controllers/       # Route handlers (invoices, payments, refunds, health/state)
│   │   ├── middleware/        # CORS, cache-control, diagnostic logging, and JSON error handling
│   │   ├── routes/            # Express API router (`/api/*`)
│   │   └── services/          # Ethereum Sepolia RPC verifier and SSE event broadcasting
│   ├── package.json
│   ├── tsconfig.json
│   └── server.ts
│
├── smart-contracts/           # Solidity smart-contract source tier
│   ├── contracts/
│   │   └── WeyvoraPaymentGateway.sol
│   └── README.md
│
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Local Development

```bash
npm install
npm run dev
```

- Runs the Express backend (`backend/server.ts`) on port `3000` with Vite middleware serving `frontend/`.
- Run unit tests: `npm test`
- Run TypeScript checks across both tiers: `npm run lint`
- Build the frontend bundle: `npm run build`

## Render Deployment

Deploy from the repository root as a **Render Web Service**:

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Environment Variables:**
  - `NODE_ENV=production` (set automatically by Render)
  - `WEYVORA_DB_PATH=/var/data/weyvora-db.json` (recommended when attaching a Render Persistent Disk)
  - Leave `VITE_API_BASE_URL` unset so frontend and `/api/*` operate on the same Render origin.
