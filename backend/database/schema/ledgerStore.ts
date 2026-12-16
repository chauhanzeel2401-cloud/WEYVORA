/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ActivityNotification,
  AppMode,
  ModeBucket,
  WeyvoraDb,
} from '../models/ledgerTypes.ts';
import {
  createEmptySepoliaBucket,
  createInitialDemoBucket,
} from '../migrations/initialSeed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

export function resolveDbPath(): string {
  const configured = process.env.WEYVORA_DB_PATH || process.env.DB_PATH || '.weyvora-db.json';
  return path.isAbsolute(configured) ? configured : path.resolve(PROJECT_ROOT, configured);
}

export const DB_PATH = resolveDbPath();

export function saveDb(dbState: WeyvoraDb): void {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbState, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function loadDb(): WeyvoraDb {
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

export function resolveMode(raw: unknown): AppMode {
  return raw === 'sepolia' ? 'sepolia' : 'demo';
}

export function addNotificationToBucket(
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

export function adjustCustomerStatsInBucket(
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

export function allocateUniqueInvoiceId(
  db: WeyvoraDb,
  mode: AppMode,
  requestedId?: string
): string {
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

export function allocateUniquePaymentLinkId(
  db: WeyvoraDb,
  mode: AppMode,
  requestedId?: string
): string {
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
