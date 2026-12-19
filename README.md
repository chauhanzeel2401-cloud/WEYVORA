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
├── backend/                   # Node.js + Express REST API, SSE sync, Firebase Auth & Sepolia verification
│   ├── database/
│   │   ├── migrations/        # Initial Demo & empty Sepolia seed builders
│   │   ├── models/            # Ledger entity & database TypeScript interfaces
│   │   └── schema/            # Drizzle PostgreSQL repository (queries & transactions)
│   ├── src/
│   │   ├── config/            # Blockchain network/token config, CORS, and Firebase Admin
│   │   ├── controllers/       # Route handlers (invoices, payments, refunds, health/state)
│   │   ├── middleware/        # Firebase Auth, CORS, diagnostic logging, and JSON error handling
│   │   ├── routes/            # Express API router (`/api/*`)
│   │   └── services/          # Ethereum Sepolia RPC verifier and SSE event broadcasting
│   ├── package.json
│   ├── tsconfig.json
│   └── server.ts
│
├── src/db/                    # Root Drizzle PostgreSQL schema, Pool client, and Drizzle Kit config
│   ├── drizzle.config.ts
│   ├── index.ts
│   └── schema.ts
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

## Deployment

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start` (automatically verifies and initializes missing PostgreSQL tables from `drizzle/0000_initial_schema.sql` before serving API requests)
- **Manual / Pre-Deploy Migration Commands:**
  - `npm run db:init` — safely creates any missing tables, columns, foreign keys, and indexes without deleting data
  - `npm run db:push` — pushes `src/db/schema.ts` directly via Drizzle Kit
- **Database Environment Variables:**
  - **Render (recommended):** `DATABASE_URL` (automatic SSL detection for `*.render.com` external hosts, overridable via `DB_SSL=true|false`)
  - **Cloud SQL / manual host:** `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (and `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` for Drizzle schema pushes)
- Leave `VITE_API_BASE_URL` empty when serving frontend and `/api/*` from the same web service.
