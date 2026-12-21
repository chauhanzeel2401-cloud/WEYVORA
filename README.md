# WEYVORA

**Stablecoin payment platform for businesses**

WEYVORA helps businesses create invoices and payment links, accept cryptocurrency payments directly to their wallets, and track payment status in one dashboard.

🌐 **Live Demo:** https://weyvora.onrender.com/

## What It Does

- Create and manage customer invoices
- Generate shareable payment links
- Accept payments in supported stablecoins and ETH
- Let customers pay through MetaMask without creating a WEYVORA account
- Verify blockchain transactions before marking invoices as paid
- Track customers, transactions, refunds, and payment activity
- Export business records as CSV files
- Use Demo mode to explore the platform with sample data

## How It Works

1. A merchant signs in with Google and sets up their business profile and wallet address.
2. The merchant creates an invoice or payment link.
3. WEYVORA generates a link that can be shared with the customer.
4. The customer opens the checkout page and connects MetaMask.
5. The customer sends the payment directly to the merchant's wallet.
6. WEYVORA checks the transaction on the blockchain and updates the payment status.

## Technology Stack

| Part | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| Database Tools | Drizzle ORM |
| Authentication | Firebase Authentication |
| Blockchain Integration | ethers.js |
| Wallet | MetaMask |
| Smart Contract | Solidity |
| Test Network | Ethereum Sepolia |
| Deployment | Render |

## Demo and Blockchain Modes

- **Demo Mode:** Explore the dashboard and workflow using sample data and simulated payments.
- **Sepolia Mode:** Test wallet payments and transaction verification on the Ethereum Sepolia test network using test tokens.

WEYVORA supports blockchain payment testing on Sepolia and can be configured for real stablecoin transactions on Ethereum Mainnet. Mainnet transactions involve real assets and blockchain gas fees. Ensure the correct network, token contracts, and production security settings are configured before processing real payments.
## Getting Started

### Requirements

To run WEYVORA locally, you will need:

- Node.js (recommended: version 22.6 or newer)
- npm
- PostgreSQL database
- A Firebase project with Google Sign-In enabled
- MetaMask (for blockchain payment testing)

### Installation

Clone the repository and open its directory:

```bash
git clone <your-repository-url>
cd WEYVORA
```

Install dependencies:

```bash
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

Add your PostgreSQL connection details to `.env`. You can use a `DATABASE_URL` connection string or the supported `SQL_*` / `PG*` database settings.

Initialize the database if needed:

```bash
npm run db:init
```

Start the development server:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

The application initializes its database schema automatically when the server starts, so the manual initialization step is optional.

## Useful Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the frontend for production |
| `npm start` | Start the production server |
| `npm test` | Run automated frontend unit tests |
| `npm run lint` | Run TypeScript checks |
| `npm run db:init` | Initialize the database |
| `npm run db:push` | Apply the Drizzle database schema |

## Project Structure

```text
WEYVORA/
├── frontend/        # React application and customer checkout
├── backend/         # Express server, APIs, and business logic
├── src/db/          # Database connection and schema
├── drizzle/         # PostgreSQL migrations
├── smart-contracts/ # Solidity contract
├── package.json     # Project scripts and dependencies
└── README.md        # Project documentation
```

## Important Notes

- Customer payments are sent directly from the customer's wallet to the merchant's settlement wallet.
- WEYVORA does not ask customers to share their wallet private keys or recovery phrases.
- The current checkout flow uses direct wallet transfers. The included Solidity gateway contract is a separate reference contract and is not currently used to process checkout payments.
- Mainnet token entries exist in the application, but Sepolia is the default testing network. The project is not presented as audited or ready for high-value production payments.
- Some Developer Settings options, such as API keys and webhook controls, are demonstration placeholders and are not fully connected to backend services.

## Deployment

WEYVORA is deployed on Render with a PostgreSQL database.

For a new deployment, configure the database connection and production environment variables in your hosting provider, build the frontend, and start the backend server. The backend serves the frontend and API from the same application.

**Live Application:** https://weyvora.onrender.com/  
**Health Check:** https://weyvora.onrender.com/api/health

## Contributing

Contributions and suggestions are welcome. Before submitting changes, run:

```bash
npm run lint
npm test
npm run build
```

Do not commit `.env` files, database passwords, Firebase service account credentials, wallet private keys, or recovery phrases.

## License

WEYVORA is licensed under the MIT License.

---

Built as a project exploring stablecoin payments, blockchain transaction verification, and business invoicing.
