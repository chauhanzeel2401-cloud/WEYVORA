/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { ethers } from 'ethers';
import type {
  ActivityNotification,
  BusinessProfile,
  Customer,
  Invoice,
  InvoiceStatus,
  PaymentLink,
  PaymentRecord,
  RefundRecord,
  SupportedTokenSymbol,
} from './src/types/index.ts';
import {
  DEFAULT_CUSTOMERS,
  DEFAULT_DEMO_PROFILE,
  DEFAULT_INVOICES,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_PAYMENT_LINKS,
  DEFAULT_REFUNDS,
  DEFAULT_SEPOLIA_PROFILE,
  DEFAULT_TRANSACTIONS,
  SEPOLIA_CONFIG,
  SEPOLIA_RPC_URLS,
  SUPPORTED_TOKENS,
} from './src/services/defaultData.ts';

type AppMode = 'demo' | 'sepolia';

interface ModeBucket {
  profile: BusinessProfile;
  customers: Customer[];
  invoices: Invoice[];
  paymentLinks: PaymentLink[];
  transactions: PaymentRecord[];
  refunds: RefundRecord[];
  notifications: ActivityNotification[];
}

interface WeyvoraDb {
  demo: ModeBucket;
  sepolia: ModeBucket;
}

interface OnChainVerificationOutput {
  verified: boolean;
  status: 'verified' | 'failed' | 'pending';
  blockNumber?: number;
  confirmations: number;
  timestamp?: string;
  reason?: string;
}

const DB_PATH = path.resolve(
  process.cwd(),
  process.env.WEYVORA_DB_PATH || process.env.DB_PATH || '.weyvora-db.json'
);
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const ERC20_TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)').toLowerCase();

function getAllowedCorsOrigins(): Set<string> {
  const allowed = new Set<string>();

  const rawList = [
    process.env.ALLOWED_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.APP_URL,
    process.env.RENDER_EXTERNAL_URL,
  ]
    .filter(Boolean)
    .join(',');

  for (const item of rawList.split(',')) {
    const clean = item.trim().replace(/\/+$/, '');
    if (clean) allowed.add(clean);
  }

  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:3000');
  }

  return allowed;
}

function isOriginAllowed(origin: string | undefined, allowList: Set<string>): boolean {
  if (!origin) return true;
  const clean = origin.trim().replace(/\/+$/, '');
  if (allowList.has(clean)) return true;
  if (/^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(clean)) return true;
  return false;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createInitialDemoBucket(): ModeBucket {
  return {
    profile: clone(DEFAULT_DEMO_PROFILE),
    customers: clone(DEFAULT_CUSTOMERS),
    invoices: clone(DEFAULT_INVOICES),
    paymentLinks: clone(DEFAULT_PAYMENT_LINKS),
    transactions: clone(DEFAULT_TRANSACTIONS),
    refunds: clone(DEFAULT_REFUNDS),
    notifications: clone(DEFAULT_NOTIFICATIONS),
  };
}

function createEmptySepoliaBucket(): ModeBucket {
  return {
    profile: clone(DEFAULT_SEPOLIA_PROFILE),
    customers: [],
    invoices: [],
    paymentLinks: [],
    transactions: [],
    refunds: [],
    notifications: [],
  };
}

function loadDb(): WeyvoraDb {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WeyvoraDb>;
      return {
        demo: parsed.demo || createInitialDemoBucket(),
        sepolia: parsed.sepolia || createEmptySepoliaBucket(),
      };
    }
  } catch (err) {
    console.error('Failed to read database file, initializing fresh store:', err);
  }
  const initial: WeyvoraDb = {
    demo: createInitialDemoBucket(),
    sepolia: createEmptySepoliaBucket(),
  };
  saveDb(initial);
  return initial;
}

function saveDb(dbState: WeyvoraDb): void {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbState, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function resolveMode(raw: unknown): AppMode {
  return raw === 'sepolia' ? 'sepolia' : 'demo';
}

function addNotificationToBucket(
  bucket: ModeBucket,
  notif: Omit<ActivityNotification, 'id' | 'timestamp' | 'read'>
): void {
  bucket.notifications.unshift({
    ...notif,
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    read: false,
  });
  bucket.notifications = bucket.notifications.slice(0, 30);
}

function adjustCustomerStatsInBucket(
  bucket: ModeBucket,
  customerId: string,
  invoicedDelta: number,
  paidDelta: number
): void {
  const cust = bucket.customers.find((c) => c.id === customerId);
  if (!cust) return;
  cust.totalInvoiced = Math.max(0, cust.totalInvoiced + invoicedDelta);
  cust.totalPaid = Math.max(0, cust.totalPaid + paidDelta);
  cust.outstanding = Math.max(0, cust.totalInvoiced - cust.totalPaid);
  if (invoicedDelta > 0) {
    cust.invoiceCount += 1;
  }
}

function allocateUniqueInvoiceId(db: WeyvoraDb, mode: AppMode, requestedId?: string): string {
  const allIds = new Set<string>([
    ...db.demo.invoices.map((i) => i.id.toUpperCase()),
    ...db.sepolia.invoices.map((i) => i.id.toUpperCase()),
  ]);

  if (requestedId && /^INV-\d{3,10}$/i.test(requestedId.trim())) {
    const candidate = requestedId.trim().toUpperCase();
    if (!allIds.has(candidate)) {
      return candidate;
    }
  }

  const base = mode === 'sepolia' ? 2001 : 1001;
  let maxNum = base - 1;
  for (const inv of db[mode].invoices) {
    const match = /^INV-(\d+)$/i.exec(inv.id);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  let nextNum = maxNum + 1;
  while (allIds.has(`INV-${nextNum}`)) {
    nextNum += 1;
  }
  return `INV-${nextNum}`;
}

function allocateUniquePaymentLinkId(db: WeyvoraDb, mode: AppMode, requestedId?: string): string {
  const allIds = new Set<string>([
    ...db.demo.paymentLinks.map((l) => l.id.toUpperCase()),
    ...db.sepolia.paymentLinks.map((l) => l.id.toUpperCase()),
  ]);

  if (requestedId && /^PLK-\d{3,10}$/i.test(requestedId.trim())) {
    const candidate = requestedId.trim().toUpperCase();
    if (!allIds.has(candidate)) {
      return candidate;
    }
  }

  const base = mode === 'sepolia' ? 9501 : 9001;
  let nextNum = base + db[mode].paymentLinks.length;
  while (allIds.has(`PLK-${nextNum}`)) {
    nextNum += 1;
  }
  return `PLK-${nextNum}`;
}

async function verifySepoliaTransactionOnChain(params: {
  transactionHash: string;
  expectedRecipient: string;
  expectedAmount: number;
  expectedTokenAddress: string;
  expectedDecimals: number;
}): Promise<OnChainVerificationOutput> {
  const {
    transactionHash,
    expectedRecipient,
    expectedAmount,
    expectedTokenAddress,
    expectedDecimals,
  } = params;

  if (!/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: 'Invalid transaction hash format.',
    };
  }

  if (!ethers.isAddress(expectedRecipient)) {
    return {
      verified: false,
      status: 'failed',
      confirmations: 0,
      reason: 'Invalid merchant settlement address configured on invoice.',
    };
  }

  const normalizedRecipient = expectedRecipient.toLowerCase();
  const normalizedToken = expectedTokenAddress.toLowerCase();
  const expectedUnits = ethers.parseUnits(expectedAmount.toString(), expectedDecimals);

  let lastError = 'Unable to query Ethereum Sepolia RPC.';

  for (const rpcUrl of SEPOLIA_RPC_URLS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl, SEPOLIA_CONFIG.chainId, {
        staticNetwork: true,
      });

      let receipt = await provider.getTransactionReceipt(transactionHash);
      for (let attempt = 0; !receipt && attempt < 4; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        receipt = await provider.getTransactionReceipt(transactionHash);
      }

      if (!receipt) {
        return {
          verified: false,
          status: 'pending',
          confirmations: 0,
          reason: 'Transaction not yet confirmed in a Sepolia block.',
        };
      }

      if (receipt.status === 0) {
        return {
          verified: false,
          status: 'failed',
          blockNumber: receipt.blockNumber,
          confirmations: 0,
          reason: 'Transaction reverted on Ethereum Sepolia.',
        };
      }

      if (normalizedToken === ZERO_ADDRESS) {
        const tx = await provider.getTransaction(transactionHash);
        if (!tx || !tx.to || tx.to.toLowerCase() !== normalizedRecipient) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Native ETH transfer recipient does not match merchant settlement wallet.',
          };
        }
        if (tx.value < expectedUnits) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Native ETH transfer amount is less than the required invoice total.',
          };
        }
      } else {
        let totalTransferred = 0n;
        for (const log of receipt.logs) {
          if (log.address.toLowerCase() !== normalizedToken) continue;
          if (!log.topics || log.topics.length < 3) continue;
          if (log.topics[0].toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
          const logTo = `0x${log.topics[2].slice(-40)}`.toLowerCase();
          if (logTo === normalizedRecipient) {
            totalTransferred += BigInt(log.data);
          }
        }

        if (totalTransferred === 0n) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: `No verified ERC-20 transfer to ${expectedRecipient} found on contract ${expectedTokenAddress}.`,
          };
        }

        if (totalTransferred < expectedUnits) {
          return {
            verified: false,
            status: 'failed',
            blockNumber: receipt.blockNumber,
            confirmations: 0,
            reason: 'Transferred ERC-20 amount is less than the invoice amount.',
          };
        }
      }

      const currentBlock = await provider.getBlockNumber();
      return {
        verified: true,
        status: 'verified',
        blockNumber: receipt.blockNumber,
        confirmations: Math.max(1, currentBlock - receipt.blockNumber + 1),
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : 'Sepolia RPC query failed.';
    }
  }

  return {
    verified: false,
    status: 'failed',
    confirmations: 0,
    reason: `Blockchain verification could not complete: ${lastError}`,
  };
}

function isTxHashAlreadyUsed(db: WeyvoraDb, txHash: string): boolean {
  const lower = txHash.toLowerCase();
  const checkBucket = (b: ModeBucket) =>
    b.transactions.some((tx) => tx.transactionHash.toLowerCase() === lower) ||
    b.invoices.some((inv) => (inv.paymentHash || '').toLowerCase() === lower);
  return checkBucket(db.sepolia) || checkBucket(db.demo);
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const db: WeyvoraDb = loadDb();
  const sseClients = new Set<Response>();
  const allowedOrigins = getAllowedCorsOrigins();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // CORS + diagnostic request/response logging for /api routes
  app.use('/api', (req: Request, res: Response, next) => {
    const start = Date.now();
    const requestOrigin = req.headers.origin;
    const originPermitted = isOriginAllowed(requestOrigin, allowedOrigins);

    if (requestOrigin) {
      if (originPermitted) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      } else {
        console.warn(`[WEYVORA CORS] Blocked request from unauthorized origin: ${requestOrigin}`);
      }
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Accept, Cache-Control, X-Requested-With'
    );
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      if (requestOrigin && !originPermitted) {
        res.status(403).json({ error: `CORS origin not allowed: ${requestOrigin}` });
        return;
      }
      res.status(204).end();
      return;
    }

    if (req.path !== '/events') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    res.on('finish', () => {
      const elapsed = Date.now() - start;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'log';
      console[level](
        `[WEYVORA API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${elapsed}ms) origin=${requestOrigin || 'same-origin'}`
      );
    });

    next();
  });

  const broadcastSync = (mode: AppMode, invoiceId?: string) => {
    const payload = JSON.stringify({
      type: 'sync',
      mode,
      invoiceId: invoiceId || null,
      timestamp: new Date().toISOString(),
    });
    for (const client of sseClients) {
      try {
        client.write(`data: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);

  // SSE stream for real-time cross-tab / cross-device synchronization
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(
      `data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`
    );
    sseClients.add(res);

    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      persistence: 'shared-json-ledger',
      dbPath: path.basename(DB_PATH),
      corsAllowedOrigins: Array.from(allowedOrigins),
      sepoliaInvoices: db.sepolia.invoices.length,
      demoInvoices: db.demo.invoices.length,
      timestamp: new Date().toISOString(),
    });
  });

  // Get complete isolated state for Demo or Sepolia mode
  app.get('/api/state', (req: Request, res: Response) => {
    const mode = resolveMode(req.query.mode);
    res.json(db[mode]);
  });

  // Fetch single invoice + merchant details by invoice ID across environments
  app.get('/api/invoices/:id', (req: Request, res: Response) => {
    const rawId = decodeURIComponent(req.params.id || '').trim();
    if (!rawId) {
      res.status(400).json({ error: 'Invoice ID is required.' });
      return;
    }

    const requestedMode = req.query.mode ? resolveMode(req.query.mode) : undefined;
    const searchOrder: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];

    for (const mode of searchOrder) {
      const bucket = db[mode];
      const invoice = bucket.invoices.find((inv) => inv.id.toLowerCase() === rawId.toLowerCase());
      if (invoice) {
        const publicProfile: BusinessProfile = {
          ...bucket.profile,
          name: invoice.merchantName || bucket.profile.name,
          settlementAddress: invoice.recipientAddress || bucket.profile.settlementAddress,
        };
        res.json({
          invoice,
          merchantProfile: publicProfile,
          mode,
        });
        return;
      }
    }

    console.warn(
      `[WEYVORA LEDGER] Invoice lookup miss for "${rawId}" (sepolia=${db.sepolia.invoices.length}, demo=${db.demo.invoices.length})`
    );
    res.status(404).json({ error: `Invoice ${rawId} not found.` });
  });

  // Fetch single payment link + merchant details by link ID
  app.get('/api/payment-links/:id', (req: Request, res: Response) => {
    const rawId = decodeURIComponent(req.params.id || '').trim();
    if (!rawId) {
      res.status(400).json({ error: 'Payment Link ID is required.' });
      return;
    }

    const searchOrder: AppMode[] = ['sepolia', 'demo'];
    for (const mode of searchOrder) {
      const bucket = db[mode];
      const paymentLink = bucket.paymentLinks.find(
        (p) => p.id.toLowerCase() === rawId.toLowerCase()
      );
      if (paymentLink) {
        res.json({
          paymentLink,
          merchantProfile: bucket.profile,
          mode,
        });
        return;
      }
    }

    res.status(404).json({ error: `Payment link ${rawId} not found.` });
  });

  // Update merchant business profile
  app.put('/api/profile', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const updates = req.body?.updates || {};
    const bucket = db[mode];

    if (
      updates.settlementAddress !== undefined &&
      !ethers.isAddress(String(updates.settlementAddress))
    ) {
      res.status(400).json({ error: 'Invalid Ethereum settlement address.' });
      return;
    }

    bucket.profile = { ...bucket.profile, ...updates, id: bucket.profile.id };
    saveDb(db);
    broadcastSync(mode);
    res.json(bucket.profile);
  });

  // Create customer
  app.post('/api/customers', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const customer = req.body?.customer as Customer | undefined;
    if (!customer || !customer.name?.trim() || !customer.email?.trim()) {
      res.status(400).json({ error: 'Customer name and email are required.' });
      return;
    }

    const bucket = db[mode];
    const existing = bucket.customers.find(
      (c) =>
        (customer.id && c.id === customer.id) ||
        c.email.toLowerCase() === customer.email.trim().toLowerCase()
    );
    if (existing) {
      res.json(existing);
      return;
    }

    const savedCustomer: Customer = {
      id: customer.id || `cust-${Date.now().toString().slice(-5)}`,
      name: customer.name.trim(),
      email: customer.email.trim(),
      company: customer.company?.trim(),
      totalInvoiced: 0,
      totalPaid: 0,
      outstanding: 0,
      invoiceCount: 0,
      createdAt: customer.createdAt || new Date().toISOString(),
    };

    bucket.customers.unshift(savedCustomer);
    saveDb(db);
    broadcastSync(mode);
    res.status(201).json(savedCustomer);
  });

  // Create invoice atomically in shared persistent DB before generating payment link
  app.post('/api/invoices', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const rawInvoice = req.body?.invoice as Partial<Invoice> | undefined;
    const rawCustomer = req.body?.customer as Partial<Customer> | undefined;

    if (
      !rawInvoice ||
      !rawInvoice.customerName?.trim() ||
      !rawInvoice.customerEmail?.trim() ||
      !rawInvoice.description?.trim() ||
      typeof rawInvoice.amount !== 'number' ||
      !Number.isFinite(rawInvoice.amount) ||
      rawInvoice.amount <= 0
    ) {
      res.status(400).json({
        error: 'Valid customer name, email, description, and positive amount are required.',
      });
      return;
    }

    const tokenConfig = SUPPORTED_TOKENS.find((t) => t.symbol === rawInvoice.tokenSymbol);
    if (!tokenConfig) {
      res.status(400).json({ error: 'Unsupported settlement currency.' });
      return;
    }

    const bucket = db[mode];

    // Atomically find or create customer record
    let customerRecord = bucket.customers.find(
      (c) =>
        (rawInvoice.customerId && c.id === rawInvoice.customerId) ||
        c.email.toLowerCase() === rawInvoice.customerEmail!.trim().toLowerCase()
    );

    if (!customerRecord) {
      customerRecord = {
        id:
          rawCustomer?.id ||
          rawInvoice.customerId ||
          `cust-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
        name: rawCustomer?.name?.trim() || rawInvoice.customerName.trim(),
        email: rawCustomer?.email?.trim() || rawInvoice.customerEmail.trim(),
        company: rawCustomer?.company?.trim(),
        totalInvoiced: 0,
        totalPaid: 0,
        outstanding: 0,
        invoiceCount: 0,
        createdAt: new Date().toISOString(),
      };
      bucket.customers.unshift(customerRecord);
    }

    const uniqueId = allocateUniqueInvoiceId(db, mode, rawInvoice.id);
    const lineItems = Array.isArray(rawInvoice.lineItems) ? rawInvoice.lineItems : [];

    const authoritativeInvoice: Invoice = {
      id: uniqueId,
      businessId: bucket.profile.id,
      merchantName: bucket.profile.name,
      recipientAddress: bucket.profile.settlementAddress,
      customerId: customerRecord.id,
      customerName: customerRecord.name,
      customerEmail: customerRecord.email,
      description: rawInvoice.description.trim(),
      amount: Number(rawInvoice.amount),
      tokenSymbol: tokenConfig.symbol as SupportedTokenSymbol,
      tokenAddress: tokenConfig.contractAddress,
      chainId: SEPOLIA_CONFIG.chainId,
      network: mode === 'sepolia' ? 'Ethereum Sepolia' : 'Demo Simulation',
      status: 'unpaid',
      lineItems,
      notes: rawInvoice.notes?.trim() || undefined,
      dueDate: rawInvoice.dueDate || new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      paymentMode: mode === 'sepolia' ? 'blockchain' : 'demo',
    };

    bucket.invoices.unshift(authoritativeInvoice);
    adjustCustomerStatsInBucket(bucket, customerRecord.id, authoritativeInvoice.amount, 0);
    addNotificationToBucket(bucket, {
      title: 'Invoice Created',
      message: `Invoice ${authoritativeInvoice.id} for ${authoritativeInvoice.amount} ${authoritativeInvoice.tokenSymbol} created for ${authoritativeInvoice.customerName}.`,
      type: 'invoice',
    });

    saveDb(db);
    broadcastSync(mode, authoritativeInvoice.id);
    res.status(201).json({
      invoice: authoritativeInvoice,
      customer: customerRecord,
      merchantProfile: bucket.profile,
      mode,
    });
  });

  // Authoritative backend verification & settlement endpoint for customer checkout
  app.post('/api/invoices/:id/pay', async (req: Request, res: Response) => {
    const rawId = decodeURIComponent(req.params.id || '').trim();
    const transactionHash = String(req.body?.transactionHash || '').trim();
    const payerAddress = String(req.body?.payerAddress || '').trim();
    const requestedExecutionMode = req.body?.executionMode === 'demo' ? 'demo' : 'blockchain';

    if (!rawId) {
      res.status(400).json({ error: 'Invoice ID is required.' });
      return;
    }

    let foundMode: AppMode | null = null;
    let targetInvoice: Invoice | undefined;
    for (const mode of ['sepolia', 'demo'] as AppMode[]) {
      const match = db[mode].invoices.find((inv) => inv.id.toLowerCase() === rawId.toLowerCase());
      if (match) {
        foundMode = mode;
        targetInvoice = match;
        break;
      }
    }

    if (!foundMode || !targetInvoice) {
      res.status(404).json({ error: `Invoice ${rawId} not found.` });
      return;
    }

    if (targetInvoice.status === 'paid') {
      res.status(409).json({
        error: `Invoice ${targetInvoice.id} has already been paid.`,
        invoice: targetInvoice,
      });
      return;
    }

    if (targetInvoice.status === 'cancelled') {
      res.status(400).json({ error: `Invoice ${targetInvoice.id} has been cancelled.` });
      return;
    }

    if (
      (targetInvoice.paymentMode === 'blockchain' || foundMode === 'sepolia') &&
      requestedExecutionMode === 'demo'
    ) {
      res.status(403).json({
        error: 'Simulated payments cannot settle live Ethereum Sepolia invoices.',
      });
      return;
    }

    if (!/^0x[0-9a-fA-F]{64}$/.test(transactionHash)) {
      res.status(400).json({ error: 'Valid 0x transaction hash is required.' });
      return;
    }

    if (isTxHashAlreadyUsed(db, transactionHash)) {
      res.status(409).json({
        error: 'Duplicate transaction detected: this transaction hash has already settled an invoice.',
      });
      return;
    }

    const bucket = db[foundMode];
    const tokenConfig =
      SUPPORTED_TOKENS.find((t) => t.symbol === targetInvoice!.tokenSymbol) || SUPPORTED_TOKENS[0];
    const expectedRecipient = targetInvoice.recipientAddress || bucket.profile.settlementAddress;
    const expectedTokenAddress = targetInvoice.tokenAddress || tokenConfig.contractAddress;

    let verification: OnChainVerificationOutput;
    if (targetInvoice.paymentMode === 'blockchain' || foundMode === 'sepolia') {
      verification = await verifySepoliaTransactionOnChain({
        transactionHash,
        expectedRecipient,
        expectedAmount: targetInvoice.amount,
        expectedTokenAddress,
        expectedDecimals: tokenConfig.decimals,
      });

      if (!verification.verified) {
        res.status(400).json({
          error: verification.reason || 'On-chain transaction verification failed.',
          verification,
        });
        return;
      }
    } else {
      verification = {
        verified: true,
        status: 'verified',
        blockNumber: 6830192 + Math.floor(Math.random() * 50),
        confirmations: 12,
        timestamp: new Date().toISOString(),
      };
    }

    const confirmedAt = verification.timestamp || new Date().toISOString();
    const newTx: PaymentRecord = {
      id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
      invoiceId: targetInvoice.id,
      customerName: targetInvoice.customerName,
      amount: targetInvoice.amount,
      tokenSymbol: targetInvoice.tokenSymbol,
      tokenAddress: expectedTokenAddress,
      payerAddress: ethers.isAddress(payerAddress)
        ? payerAddress
        : '0x38F1C4E280A19F8803E746C422894E412F0B9A10',
      recipientAddress: expectedRecipient,
      chainId: targetInvoice.chainId || SEPOLIA_CONFIG.chainId,
      transactionHash,
      status: 'confirmed',
      mode: targetInvoice.paymentMode,
      submittedAt: confirmedAt,
      confirmedAt,
      blockNumber: verification.blockNumber,
      refundedAmount: 0,
    };

    bucket.transactions.unshift(newTx);
    targetInvoice.status = 'paid';
    targetInvoice.paymentHash = transactionHash;
    targetInvoice.paidAt = confirmedAt;
    adjustCustomerStatsInBucket(bucket, targetInvoice.customerId, 0, targetInvoice.amount);

    addNotificationToBucket(bucket, {
      title: 'Payment Settled',
      message: `${targetInvoice.amount} ${targetInvoice.tokenSymbol} verified for ${targetInvoice.id}.`,
      type: 'payment',
    });

    saveDb(db);
    broadcastSync(foundMode, targetInvoice.id);
    res.status(200).json({
      ok: true,
      invoice: targetInvoice,
      transaction: newTx,
      verification,
      mode: foundMode,
    });
  });

  // Update invoice status (restricted: cannot mark paid without verified tx proof)
  app.patch('/api/invoices/:id/status', (req: Request, res: Response) => {
    const rawId = decodeURIComponent(req.params.id || '').trim();
    const status = req.body?.status as InvoiceStatus | undefined;
    const requestedBusinessId = req.body?.businessId as string | undefined;
    const requestedMode = req.body?.mode ? resolveMode(req.body.mode) : undefined;

    if (!rawId || !status) {
      res.status(400).json({ error: 'Invoice ID and status are required.' });
      return;
    }

    if (status === 'paid') {
      res.status(403).json({
        error: 'Invoices cannot be marked paid without verified transaction settlement via /api/invoices/:id/pay.',
      });
      return;
    }

    const modes: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];
    for (const mode of modes) {
      const bucket = db[mode];
      const current = bucket.invoices.find((inv) => inv.id.toLowerCase() === rawId.toLowerCase());
      if (current) {
        if (requestedBusinessId && current.businessId !== requestedBusinessId) {
          res.status(403).json({ error: 'Unauthorized invoice modification.' });
          return;
        }
        if (current.status === 'paid') {
          res.status(409).json({ error: 'Paid invoices are immutable and cannot be modified.' });
          return;
        }
        const previousStatus = current.status;
        current.status = status;

        if (status === 'cancelled' && previousStatus !== 'cancelled') {
          adjustCustomerStatsInBucket(bucket, current.customerId, -current.amount, 0);
        }

        saveDb(db);
        broadcastSync(mode, current.id);
        res.json({ ok: true, invoice: current, mode });
        return;
      }
    }

    res.status(404).json({ error: `Invoice ${rawId} not found.` });
  });

  // Record verified payment transaction (validates link/invoice terms & prevents tampering/duplicates)
  app.post('/api/transactions', async (req: Request, res: Response) => {
    const record = req.body?.transaction as PaymentRecord | undefined;
    const explicitMode = req.body?.mode as AppMode | undefined;
    if (!record || !record.transactionHash || typeof record.amount !== 'number' || record.amount <= 0) {
      res.status(400).json({ error: 'Valid transaction payload is required.' });
      return;
    }

    const mode: AppMode = record.mode === 'blockchain' ? 'sepolia' : explicitMode || 'demo';
    const bucket = db[mode];

    if (isTxHashAlreadyUsed(db, record.transactionHash)) {
      const existing = bucket.transactions.find(
        (tx) => tx.transactionHash.toLowerCase() === record.transactionHash.toLowerCase()
      );
      if (existing && existing.invoiceId.toLowerCase() === record.invoiceId.toLowerCase()) {
        res.json(existing);
        return;
      }
      res.status(409).json({ error: 'Duplicate transaction hash rejected.' });
      return;
    }

    // Check if paying a payment link
    const targetLink = bucket.paymentLinks.find(
      (lnk) => lnk.id.toLowerCase() === (record.invoiceId || '').toLowerCase()
    );

    if (targetLink) {
      if (!targetLink.isActive) {
        res.status(400).json({ error: 'Payment link is inactive.' });
        return;
      }
      if (!targetLink.allowCustomAmount && Number(record.amount) !== Number(targetLink.amount)) {
        res.status(400).json({ error: 'Submitted amount does not match fixed payment link amount.' });
        return;
      }
      if (record.tokenSymbol !== targetLink.tokenSymbol) {
        res.status(400).json({ error: 'Submitted token does not match payment link currency.' });
        return;
      }
    }

    const tokenConfig =
      SUPPORTED_TOKENS.find((t) => t.symbol === record.tokenSymbol) || SUPPORTED_TOKENS[0];
    const authoritativeRecipient = bucket.profile.settlementAddress;

    let verification: OnChainVerificationOutput | null = null;
    if (mode === 'sepolia' || record.mode === 'blockchain') {
      verification = await verifySepoliaTransactionOnChain({
        transactionHash: record.transactionHash,
        expectedRecipient: authoritativeRecipient,
        expectedAmount: record.amount,
        expectedTokenAddress: tokenConfig.contractAddress,
        expectedDecimals: tokenConfig.decimals,
      });

      if (!verification.verified) {
        res.status(400).json({
          error: verification.reason || 'On-chain transaction verification failed.',
        });
        return;
      }
    }

    const sanitizedTx: PaymentRecord = {
      ...record,
      id: `pay-rec-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 100)}`,
      tokenAddress: tokenConfig.contractAddress,
      recipientAddress: authoritativeRecipient,
      chainId: SEPOLIA_CONFIG.chainId,
      status: 'confirmed',
      submittedAt: new Date().toISOString(),
      confirmedAt: verification?.timestamp || record.confirmedAt || new Date().toISOString(),
      blockNumber: verification?.blockNumber ?? record.blockNumber,
      refundedAmount: 0,
    };

    bucket.transactions.unshift(sanitizedTx);

    if (targetLink) {
      targetLink.timesUsed += 1;
      targetLink.totalCollected += sanitizedTx.amount;
    }

    addNotificationToBucket(bucket, {
      title: 'Payment Settled',
      message: `${sanitizedTx.amount} ${sanitizedTx.tokenSymbol} received from ${sanitizedTx.customerName || 'Customer'}.`,
      type: 'payment',
    });

    saveDb(db);
    broadcastSync(mode, sanitizedTx.invoiceId);
    res.status(201).json(sanitizedTx);
  });

  // Create payment link
  app.post('/api/payment-links', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const link = req.body?.paymentLink as PaymentLink | undefined;
    if (!link || !link.title?.trim()) {
      res.status(400).json({ error: 'Valid payment link payload is required.' });
      return;
    }

    const bucket = db[mode];
    const savedLink: PaymentLink = {
      ...link,
      id: allocateUniquePaymentLinkId(db, mode, link.id),
      timesUsed: 0,
      totalCollected: 0,
      createdAt: new Date().toISOString(),
    };

    bucket.paymentLinks.unshift(savedLink);
    saveDb(db);
    broadcastSync(mode);
    res.status(201).json(savedLink);
  });

  // Toggle payment link status
  app.patch('/api/payment-links/:id/toggle', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const id = decodeURIComponent(req.params.id || '').trim();
    const bucket = db[mode];
    const link = bucket.paymentLinks.find((l) => l.id.toLowerCase() === id.toLowerCase());
    if (!link) {
      res.status(404).json({ error: 'Payment link not found.' });
      return;
    }
    link.isActive = !link.isActive;
    saveDb(db);
    broadcastSync(mode);
    res.json(link);
  });

  // Process refund
  app.post('/api/refunds', (req: Request, res: Response) => {
    const refund = req.body?.refund as RefundRecord | undefined;
    if (!refund || !refund.paymentId || typeof refund.amount !== 'number' || refund.amount <= 0) {
      res.status(400).json({ error: 'Valid refund payload is required.' });
      return;
    }

    const mode: AppMode = refund.mode === 'blockchain' ? 'sepolia' : 'demo';
    const bucket = db[mode];
    const payment = bucket.transactions.find((t) => t.id === refund.paymentId);
    if (!payment) {
      res.status(404).json({ error: 'Original payment record not found.' });
      return;
    }

    const alreadyRefunded = payment.refundedAmount || 0;
    const remaining = payment.amount - alreadyRefunded;
    if (refund.amount > remaining) {
      res.status(400).json({ error: 'Refund amount exceeds remaining refundable balance.' });
      return;
    }

    payment.refundedAmount = alreadyRefunded + refund.amount;
    bucket.refunds.unshift(refund);
    addNotificationToBucket(bucket, {
      title: 'Refund Executed',
      message: `Refund of ${refund.amount} ${payment.tokenSymbol} processed for ${payment.invoiceId}.`,
      type: 'refund',
    });

    saveDb(db);
    broadcastSync(mode, payment.invoiceId);
    res.status(201).json(refund);
  });

  // Mark notifications read
  app.post('/api/notifications/read', (req: Request, res: Response) => {
    const mode = resolveMode(req.body?.mode);
    const bucket = db[mode];
    bucket.notifications.forEach((n) => {
      n.read = true;
    });
    saveDb(db);
    broadcastSync(mode);
    res.json({ ok: true });
  });

  // Reset demo data without modifying Sepolia
  app.post('/api/reset-demo', (_req: Request, res: Response) => {
    db.demo = createInitialDemoBucket();
    saveDb(db);
    broadcastSync('demo');
    res.json({ ok: true });
  });

  // Clear Sepolia test records without modifying Demo
  app.post('/api/clear-sepolia', (_req: Request, res: Response) => {
    db.sepolia = createEmptySepoliaBucket();
    saveDb(db);
    broadcastSync('sepolia');
    res.json({ ok: true });
  });

  // Return JSON 404 for unmatched /api routes instead of falling through to SPA HTML
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: `API route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Global JSON error handler for unexpected API exceptions
  app.use('/api', (err: unknown, req: Request, res: Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error(`[WEYVORA API ERROR] ${req.method} ${req.originalUrl}:`, err);
    if (!res.headersSent) {
      res.status(500).json({
        error: message,
        path: req.originalUrl,
      });
    }
  });

  // Mount Vite middleware in development, or serve static dist in production / Render
  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[WEYVORA] Server listening on http://0.0.0.0:${port} | DB=${DB_PATH} | CORS=[${Array.from(allowedOrigins).join(', ')}]`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start WEYVORA server:', err);
  process.exit(1);
});
