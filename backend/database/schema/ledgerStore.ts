/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  customers,
  invoices,
  merchantProfiles,
  notifications,
  paymentLinks,
  refunds,
  transactions,
  users,
} from '../../../src/db/schema.ts';
import type {
  ActivityNotification,
  AppMode,
  BusinessProfile,
  Customer,
  Invoice,
  InvoiceStatus,
  ModeBucket,
  OnChainVerificationOutput,
  PaymentLink,
  PaymentRecord,
  RefundRecord,
  SupportedTokenSymbol,
} from '../models/ledgerTypes.ts';
import {
  createEmptySepoliaBucket,
  createInitialDemoBucket,
  DEFAULT_DEMO_PROFILE,
  DEFAULT_SEPOLIA_PROFILE,
} from '../migrations/initialSeed.ts';
import {
  DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS,
  DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS,
  findRegistryTokenByAddress,
  getNetworkByChainId,
} from '../../src/config/tokenRegistry.ts';

interface PgLikeError {
  code?: string;
  detail?: string;
  table?: string;
  column?: string;
  constraint?: string;
  message?: string;
  cause?: unknown;
}

function extractPgError(error: unknown): PgLikeError {
  const err = (error ?? {}) as PgLikeError;
  const cause = (err.cause ?? {}) as PgLikeError;
  return {
    code: cause.code || err.code,
    detail: cause.detail || err.detail,
    table: cause.table || err.table,
    column: cause.column || err.column,
    constraint: cause.constraint || err.constraint,
    message: cause.message || err.message,
  };
}

function wrapDbError(context: string, error: unknown): never {
  const pgErr = extractPgError(error);
  console.error(`[WEYVORA DB] ${context}:`, {
    code: pgErr.code,
    table: pgErr.table,
    column: pgErr.column,
    constraint: pgErr.constraint,
    detail: pgErr.detail,
    message: pgErr.message,
    error,
  });

  switch (pgErr.code) {
    case '42P01':
      throw new Error(
        'Database schema is not initialized (missing required table). Run npm run db:init and restart the server.',
        { cause: error }
      );
    case '42703':
      throw new Error(
        'Database schema is missing a required column. Run npm run db:init and restart the server.',
        { cause: error }
      );
    case '23505':
      throw new Error('A record with this unique identifier already exists.', { cause: error });
    case '23503':
      throw new Error('A referenced merchant, customer, or payment record does not exist.', {
        cause: error,
      });
    case '22P02':
      throw new Error('Invalid data format submitted to the database.', { cause: error });
    case '28P01':
      throw new Error(
        'Database authentication failed. Check your PostgreSQL credentials in environment variables.',
        { cause: error }
      );
    case 'ECONNREFUSED':
    case 'ENOTFOUND':
    case 'ETIMEDOUT':
    case '57P03':
      throw new Error(
        'Unable to connect to the PostgreSQL database. Check database availability and connection settings.',
        { cause: error }
      );
    default:
      throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export function resolveMode(raw: unknown): AppMode {
  return raw === 'sepolia' ? 'sepolia' : 'demo';
}

function mapProfileRow(row: typeof merchantProfiles.$inferSelect): BusinessProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    category: row.category,
    displayCurrency: row.displayCurrency as BusinessProfile['displayCurrency'],
    preferredToken: row.preferredToken as SupportedTokenSymbol,
    settlementAddress: row.settlementAddress,
    acceptedChainIds: Array.isArray(row.acceptedChainIdsJson) && row.acceptedChainIdsJson.length > 0
      ? row.acceptedChainIdsJson
      : [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS],
    acceptedTokenIds: Array.isArray(row.acceptedTokenIdsJson) && row.acceptedTokenIdsJson.length > 0
      ? row.acceptedTokenIdsJson
      : [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS],
    customTokens: Array.isArray(row.customTokensJson) ? row.customTokensJson : [],
    defaultChainId: typeof row.defaultChainId === 'number' ? row.defaultChainId : 11155111,
    defaultTokenId: row.defaultTokenId || 'sepolia:usdc-circle',
    testnetMode: row.testnetMode,
    createdAt: row.createdAt,
  };
}

function mapCustomerRow(row: typeof customers.$inferSelect): Customer {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    company: row.company ?? undefined,
    totalInvoiced: row.totalInvoiced,
    totalPaid: row.totalPaid,
    outstanding: row.outstanding,
    invoiceCount: row.invoiceCount,
    createdAt: row.createdAt,
  };
}

function mapInvoiceRow(row: typeof invoices.$inferSelect): Invoice {
  const chainId = row.chainId ?? 11155111;
  const registryMatch = findRegistryTokenByAddress(chainId, row.tokenAddress);
  const resolvedDecimals =
    typeof row.tokenDecimals === 'number'
      ? row.tokenDecimals
      : registryMatch?.decimals ?? 6;
  const resolvedTokenId = row.tokenId ?? registryMatch?.id ?? undefined;
  const resolvedVerification =
    (row.tokenVerificationStatus as Invoice['tokenVerificationStatus']) ??
    registryMatch?.verificationStatus ??
    undefined;
  const acceptedTokenIds =
    Array.isArray(row.acceptedTokenIdsJson) && row.acceptedTokenIdsJson.length > 0
      ? row.acceptedTokenIdsJson
      : resolvedTokenId
        ? [resolvedTokenId]
        : [];

  return {
    id: row.id,
    businessId: row.businessId,
    merchantName: row.merchantName ?? undefined,
    recipientAddress: row.recipientAddress ?? undefined,
    customerId: row.customerId,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    description: row.description,
    amount: row.amount,
    tokenSymbol: row.tokenSymbol as SupportedTokenSymbol,
    tokenAddress: row.tokenAddress,
    tokenId: resolvedTokenId,
    tokenDecimals: resolvedDecimals,
    tokenVerificationStatus: resolvedVerification,
    acceptedTokenIds,
    chainId,
    network: row.network ?? getNetworkByChainId(chainId)?.name ?? undefined,
    status: row.status as InvoiceStatus,
    lineItems: row.lineItemsJson ?? [],
    notes: row.notes ?? undefined,
    dueDate: row.dueDate,
    createdAt: row.createdAt,
    paidAt: row.paidAt ?? undefined,
    paymentHash: row.paymentHash ?? undefined,
    paymentMode: row.paymentMode as 'demo' | 'blockchain',
  };
}

function mapPaymentLinkRow(row: typeof paymentLinks.$inferSelect): PaymentLink {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    amount: row.amount,
    allowCustomAmount: row.allowCustomAmount,
    tokenSymbol: row.tokenSymbol as SupportedTokenSymbol,
    invoiceId: row.invoiceId ?? undefined,
    customerId: row.customerId ?? undefined,
    expiresAt: row.expiresAt ?? undefined,
    isActive: row.isActive,
    timesUsed: row.timesUsed,
    totalCollected: row.totalCollected,
    createdAt: row.createdAt,
  };
}

function mapTransactionRow(row: typeof transactions.$inferSelect): PaymentRecord {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    customerName: row.customerName,
    amount: row.amount,
    tokenSymbol: row.tokenSymbol as SupportedTokenSymbol,
    tokenAddress: row.tokenAddress,
    payerAddress: row.payerAddress,
    recipientAddress: row.recipientAddress,
    chainId: row.chainId,
    transactionHash: row.transactionHash,
    status: row.status as PaymentRecord['status'],
    mode: row.paymentMode as 'demo' | 'blockchain',
    submittedAt: row.submittedAt,
    confirmedAt: row.confirmedAt ?? undefined,
    blockNumber: row.blockNumber ?? undefined,
    refundedAmount: row.refundedAmount,
  };
}

function mapRefundRow(row: typeof refunds.$inferSelect): RefundRecord {
  return {
    id: row.id,
    paymentId: row.paymentId,
    invoiceId: row.invoiceId,
    amount: row.amount,
    tokenSymbol: row.tokenSymbol as SupportedTokenSymbol,
    reason: row.reason,
    status: row.status as RefundRecord['status'],
    transactionHash: row.transactionHash ?? undefined,
    mode: row.paymentMode as 'demo' | 'blockchain',
    requestedAt: row.requestedAt,
    completedAt: row.completedAt ?? undefined,
  };
}

function mapNotificationRow(row: typeof notifications.$inferSelect): ActivityNotification {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    timestamp: row.timestamp,
    read: row.read,
    type: row.type as ActivityNotification['type'],
  };
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('getOrCreateUser failed', error);
  }
}

export async function ensureUserAndMerchantSession(
  uid: string,
  email: string,
  mode: AppMode
): Promise<{
  user: { uid: string; email: string };
  profile: BusinessProfile;
  registered: boolean;
}> {
  try {
    const userRow = await getOrCreateUser(uid, email);
    for (const targetMode of ['sepolia', 'demo'] as AppMode[]) {
      await ensureModeSeeded(targetMode);
      const profileRows = await db
        .select()
        .from(merchantProfiles)
        .where(eq(merchantProfiles.mode, targetMode))
        .limit(1);

      if (profileRows[0] && !profileRows[0].ownerUid) {
        await db
          .update(merchantProfiles)
          .set({ ownerUid: uid })
          .where(eq(merchantProfiles.id, profileRows[0].id));
      }
    }

    const activeRows = await db
      .select()
      .from(merchantProfiles)
      .where(eq(merchantProfiles.mode, mode))
      .limit(1);

    const profile = activeRows[0]
      ? mapProfileRow(activeRows[0])
      : mode === 'sepolia'
        ? { ...DEFAULT_SEPOLIA_PROFILE }
        : { ...DEFAULT_DEMO_PROFILE };

    return {
      user: { uid: userRow.uid, email: userRow.email },
      profile,
      registered: Boolean(activeRows[0]),
    };
  } catch (error) {
    wrapDbError('ensureUserAndMerchantSession failed', error);
  }
}

export async function ensureModeSeeded(mode: AppMode): Promise<void> {
  try {
    const existing = await db
      .select({ id: merchantProfiles.id })
      .from(merchantProfiles)
      .where(eq(merchantProfiles.mode, mode))
      .limit(1);

    if (existing.length > 0) return;

    if (mode === 'sepolia') {
      const sepolia = createEmptySepoliaBucket();
      await db
        .insert(merchantProfiles)
        .values({
          id: sepolia.profile.id,
          mode: 'sepolia',
          name: sepolia.profile.name,
          email: sepolia.profile.email,
          category: sepolia.profile.category,
          displayCurrency: sepolia.profile.displayCurrency,
          preferredToken: sepolia.profile.preferredToken,
          settlementAddress: sepolia.profile.settlementAddress,
          testnetMode: sepolia.profile.testnetMode,
          createdAt: sepolia.profile.createdAt,
        })
        .onConflictDoNothing();
      return;
    }

    const demo = createInitialDemoBucket();
    await db.transaction(async (tx) => {
      await tx
        .insert(merchantProfiles)
        .values({
          id: demo.profile.id,
          mode: 'demo',
          name: demo.profile.name,
          email: demo.profile.email,
          category: demo.profile.category,
          displayCurrency: demo.profile.displayCurrency,
          preferredToken: demo.profile.preferredToken,
          settlementAddress: demo.profile.settlementAddress,
          testnetMode: demo.profile.testnetMode,
          createdAt: demo.profile.createdAt,
        })
        .onConflictDoNothing();

      if (demo.customers.length > 0) {
        await tx
          .insert(customers)
          .values(
            demo.customers.map((c) => ({
              id: c.id,
              mode: 'demo',
              name: c.name,
              email: c.email,
              company: c.company ?? null,
              totalInvoiced: c.totalInvoiced,
              totalPaid: c.totalPaid,
              outstanding: c.outstanding,
              invoiceCount: c.invoiceCount,
              createdAt: c.createdAt,
            }))
          )
          .onConflictDoNothing();
      }

      if (demo.invoices.length > 0) {
        await tx
          .insert(invoices)
          .values(
            demo.invoices.map((inv) => ({
              id: inv.id,
              mode: 'demo',
              businessId: inv.businessId,
              merchantName: inv.merchantName ?? demo.profile.name,
              recipientAddress: inv.recipientAddress ?? demo.profile.settlementAddress,
              customerId: inv.customerId,
              customerName: inv.customerName,
              customerEmail: inv.customerEmail,
              description: inv.description,
              amount: inv.amount,
              tokenSymbol: inv.tokenSymbol,
              tokenAddress: inv.tokenAddress,
              chainId: inv.chainId ?? null,
              network: inv.network ?? null,
              status: inv.status,
              lineItemsJson: inv.lineItems,
              notes: inv.notes ?? null,
              dueDate: inv.dueDate,
              createdAt: inv.createdAt,
              paidAt: inv.paidAt ?? null,
              paymentHash: inv.paymentHash ?? null,
              paymentMode: inv.paymentMode,
            }))
          )
          .onConflictDoNothing();
      }

      if (demo.paymentLinks.length > 0) {
        await tx
          .insert(paymentLinks)
          .values(
            demo.paymentLinks.map((lnk) => ({
              id: lnk.id,
              mode: 'demo',
              title: lnk.title,
              description: lnk.description,
              amount: lnk.amount,
              allowCustomAmount: lnk.allowCustomAmount,
              tokenSymbol: lnk.tokenSymbol,
              invoiceId: lnk.invoiceId ?? null,
              customerId: lnk.customerId ?? null,
              expiresAt: lnk.expiresAt ?? null,
              isActive: lnk.isActive,
              timesUsed: lnk.timesUsed,
              totalCollected: lnk.totalCollected,
              createdAt: lnk.createdAt,
            }))
          )
          .onConflictDoNothing();
      }

      if (demo.transactions.length > 0) {
        await tx
          .insert(transactions)
          .values(
            demo.transactions.map((t) => ({
              id: t.id,
              mode: 'demo',
              invoiceId: t.invoiceId,
              customerName: t.customerName,
              amount: t.amount,
              tokenSymbol: t.tokenSymbol,
              tokenAddress: t.tokenAddress,
              payerAddress: t.payerAddress,
              recipientAddress: t.recipientAddress,
              chainId: t.chainId,
              transactionHash: t.transactionHash,
              status: t.status,
              paymentMode: t.mode,
              submittedAt: t.submittedAt,
              confirmedAt: t.confirmedAt ?? null,
              blockNumber: t.blockNumber ?? null,
              refundedAmount: t.refundedAmount,
            }))
          )
          .onConflictDoNothing();
      }

      if (demo.refunds.length > 0) {
        await tx
          .insert(refunds)
          .values(
            demo.refunds.map((r) => ({
              id: r.id,
              mode: 'demo',
              paymentId: r.paymentId,
              invoiceId: r.invoiceId,
              amount: r.amount,
              tokenSymbol: r.tokenSymbol,
              reason: r.reason,
              status: r.status,
              transactionHash: r.transactionHash ?? null,
              paymentMode: r.mode,
              requestedAt: r.requestedAt,
              completedAt: r.completedAt ?? null,
            }))
          )
          .onConflictDoNothing();
      }

      if (demo.notifications.length > 0) {
        await tx
          .insert(notifications)
          .values(
            demo.notifications.map((n) => ({
              id: n.id,
              mode: 'demo',
              title: n.title,
              message: n.message,
              timestamp: n.timestamp,
              read: n.read,
              type: n.type,
            }))
          )
          .onConflictDoNothing();
      }
    });
  } catch (error) {
    wrapDbError(`ensureModeSeeded(${mode}) failed`, error);
  }
}

export async function getModeBucket(mode: AppMode): Promise<ModeBucket> {
  try {
    await ensureModeSeeded(mode);
    const [
      profileRows,
      customerRows,
      invoiceRows,
      linkRows,
      txRows,
      refundRows,
      notifRows,
    ] = await Promise.all([
      db.select().from(merchantProfiles).where(eq(merchantProfiles.mode, mode)).limit(1),
      db
        .select()
        .from(customers)
        .where(eq(customers.mode, mode))
        .orderBy(desc(customers.createdAt)),
      db
        .select()
        .from(invoices)
        .where(eq(invoices.mode, mode))
        .orderBy(desc(invoices.createdAt)),
      db
        .select()
        .from(paymentLinks)
        .where(eq(paymentLinks.mode, mode))
        .orderBy(desc(paymentLinks.createdAt)),
      db
        .select()
        .from(transactions)
        .where(eq(transactions.mode, mode))
        .orderBy(desc(transactions.submittedAt)),
      db
        .select()
        .from(refunds)
        .where(eq(refunds.mode, mode))
        .orderBy(desc(refunds.requestedAt)),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.mode, mode))
        .orderBy(desc(notifications.timestamp))
        .limit(30),
    ]);

    const fallbackProfile =
      mode === 'sepolia' ? DEFAULT_SEPOLIA_PROFILE : DEFAULT_DEMO_PROFILE;

    return {
      profile: profileRows[0] ? mapProfileRow(profileRows[0]) : { ...fallbackProfile },
      customers: customerRows.map(mapCustomerRow),
      invoices: invoiceRows.map(mapInvoiceRow),
      paymentLinks: linkRows.map(mapPaymentLinkRow),
      transactions: txRows.map(mapTransactionRow),
      refunds: refundRows.map(mapRefundRow),
      notifications: notifRows.map(mapNotificationRow),
    };
  } catch (error) {
    wrapDbError(`getModeBucket(${mode}) failed`, error);
  }
}

export async function findInvoiceForCheckout(
  rawId: string,
  requestedMode?: AppMode
): Promise<{ invoice: Invoice; merchantProfile: BusinessProfile; mode: AppMode } | null> {
  try {
    const searchOrder: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];
    for (const mode of searchOrder) {
      await ensureModeSeeded(mode);
      const rows = await db
        .select()
        .from(invoices)
        .where(sql`lower(${invoices.id}) = ${rawId.toLowerCase()} AND ${invoices.mode} = ${mode}`)
        .limit(1);

      if (rows[0]) {
        const inv = mapInvoiceRow(rows[0]);
        const profileRows = await db
          .select()
          .from(merchantProfiles)
          .where(eq(merchantProfiles.mode, mode))
          .limit(1);
        const baseProfile = profileRows[0]
          ? mapProfileRow(profileRows[0])
          : mode === 'sepolia'
            ? { ...DEFAULT_SEPOLIA_PROFILE }
            : { ...DEFAULT_DEMO_PROFILE };

        return {
          invoice: inv,
          merchantProfile: {
            ...baseProfile,
            name: inv.merchantName || baseProfile.name,
            settlementAddress: inv.recipientAddress || baseProfile.settlementAddress,
          },
          mode,
        };
      }
    }
    return null;
  } catch (error) {
    wrapDbError(`findInvoiceForCheckout(${rawId}) failed`, error);
  }
}

export async function findPaymentLinkForCheckout(
  rawId: string
): Promise<{ paymentLink: PaymentLink; merchantProfile: BusinessProfile; mode: AppMode } | null> {
  try {
    for (const mode of ['sepolia', 'demo'] as AppMode[]) {
      await ensureModeSeeded(mode);
      const rows = await db
        .select()
        .from(paymentLinks)
        .where(
          sql`lower(${paymentLinks.id}) = ${rawId.toLowerCase()} AND ${paymentLinks.mode} = ${mode}`
        )
        .limit(1);
      if (rows[0]) {
        const profileRows = await db
          .select()
          .from(merchantProfiles)
          .where(eq(merchantProfiles.mode, mode))
          .limit(1);
        const baseProfile = profileRows[0]
          ? mapProfileRow(profileRows[0])
          : mode === 'sepolia'
            ? { ...DEFAULT_SEPOLIA_PROFILE }
            : { ...DEFAULT_DEMO_PROFILE };
        return {
          paymentLink: mapPaymentLinkRow(rows[0]),
          merchantProfile: baseProfile,
          mode,
        };
      }
    }
    return null;
  } catch (error) {
    wrapDbError(`findPaymentLinkForCheckout(${rawId}) failed`, error);
  }
}

export async function allocateUniqueInvoiceId(
  mode: AppMode,
  requestedId?: string
): Promise<string> {
  const existingRows = await db
    .select({ id: invoices.id, mode: invoices.mode })
    .from(invoices);

  const allIds = new Set<string>(existingRows.map((r) => r.id.toUpperCase()));
  if (requestedId && /^INV-\d{3,10}$/i.test(requestedId.trim())) {
    const candidate = requestedId.trim().toUpperCase();
    if (!allIds.has(candidate)) {
      return candidate;
    }
  }

  const base = mode === 'sepolia' ? 2001 : 1001;
  let maxNum = base - 1;
  for (const row of existingRows) {
    if (row.mode !== mode) continue;
    const match = /^INV-(\d+)$/i.exec(row.id);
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

export async function allocateUniquePaymentLinkId(
  mode: AppMode,
  requestedId?: string
): Promise<string> {
  const existingRows = await db
    .select({ id: paymentLinks.id, mode: paymentLinks.mode })
    .from(paymentLinks);

  const allIds = new Set<string>(existingRows.map((r) => r.id.toUpperCase()));
  if (requestedId && /^PLK-\d{3,10}$/i.test(requestedId.trim())) {
    const candidate = requestedId.trim().toUpperCase();
    if (!allIds.has(candidate)) {
      return candidate;
    }
  }

  const modeCount = existingRows.filter((r) => r.mode === mode).length;
  const base = mode === 'sepolia' ? 9501 : 9001;
  let nextNum = base + modeCount;
  while (allIds.has(`PLK-${nextNum}`)) {
    nextNum += 1;
  }
  return `PLK-${nextNum}`;
}

export async function createInvoiceInDb(params: {
  mode: AppMode;
  rawInvoice: Partial<Invoice>;
  rawCustomer?: Partial<Customer>;
  tokenSymbol: SupportedTokenSymbol;
  tokenAddress: string;
  tokenId?: string;
  tokenDecimals?: number;
  tokenVerificationStatus?: Invoice['tokenVerificationStatus'];
  acceptedTokenIds?: string[];
  networkName?: string;
  chainId: number;
}): Promise<{
  invoice: Invoice;
  customer: Customer;
  merchantProfile: BusinessProfile;
  mode: AppMode;
}> {
  const {
    mode,
    rawInvoice,
    rawCustomer,
    tokenSymbol,
    tokenAddress,
    tokenId,
    tokenDecimals,
    tokenVerificationStatus,
    acceptedTokenIds,
    networkName,
    chainId,
  } = params;
  try {
    await ensureModeSeeded(mode);
    return await db.transaction(async (tx) => {
      const profileRows = await tx
        .select()
        .from(merchantProfiles)
        .where(eq(merchantProfiles.mode, mode))
        .limit(1);

      let profile: BusinessProfile;
      if (profileRows[0]) {
        profile = mapProfileRow(profileRows[0]);
      } else {
        const fallback =
          mode === 'sepolia' ? { ...DEFAULT_SEPOLIA_PROFILE } : { ...DEFAULT_DEMO_PROFILE };
        const [insertedProfile] = await tx
          .insert(merchantProfiles)
          .values({
            id: fallback.id,
            mode,
            name: fallback.name,
            email: fallback.email,
            category: fallback.category,
            displayCurrency: fallback.displayCurrency,
            preferredToken: fallback.preferredToken,
            settlementAddress: fallback.settlementAddress,
            testnetMode: fallback.testnetMode,
            createdAt: fallback.createdAt,
          })
          .onConflictDoNothing()
          .returning();
        profile = insertedProfile ? mapProfileRow(insertedProfile) : fallback;
      }

      const customerEmail = rawInvoice.customerEmail!.trim();
      const customerRows = await tx
        .select()
        .from(customers)
        .where(
          sql`${customers.mode} = ${mode} AND (lower(${customers.email}) = ${customerEmail.toLowerCase()} OR ${customers.id} = ${rawInvoice.customerId || ''})`
        )
        .limit(1);

      let customerRecord: Customer;
      if (customerRows[0]) {
        customerRecord = mapCustomerRow(customerRows[0]);
      } else {
        let candidateCustomerId =
          rawCustomer?.id?.trim() ||
          rawInvoice.customerId?.trim() ||
          `cust-${mode === 'sepolia' ? 'sep' : 'demo'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

        // Avoid primary key collisions if a customer ID already exists in the other mode.
        const idConflict = await tx
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.id, candidateCustomerId))
          .limit(1);
        if (idConflict.length > 0) {
          candidateCustomerId = `cust-${mode === 'sepolia' ? 'sep' : 'demo'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        }

        customerRecord = {
          id: candidateCustomerId,
          name: rawCustomer?.name?.trim() || rawInvoice.customerName!.trim(),
          email: rawCustomer?.email?.trim() || customerEmail,
          company: rawCustomer?.company?.trim(),
          totalInvoiced: 0,
          totalPaid: 0,
          outstanding: 0,
          invoiceCount: 0,
          createdAt: new Date().toISOString(),
        };
        await tx.insert(customers).values({
          id: customerRecord.id,
          mode,
          name: customerRecord.name,
          email: customerRecord.email,
          company: customerRecord.company ?? null,
          totalInvoiced: 0,
          totalPaid: 0,
          outstanding: 0,
          invoiceCount: 0,
          createdAt: customerRecord.createdAt,
        });
      }

      const uniqueId = await allocateUniqueInvoiceId(mode, rawInvoice.id);
      const rawLineItems = Array.isArray(rawInvoice.lineItems) ? rawInvoice.lineItems : [];
      const lineItems = rawLineItems.map((item, idx) => {
        const quantity =
          typeof item?.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0
            ? item.quantity
            : 1;
        const unitPrice =
          typeof item?.unitPrice === 'number' && Number.isFinite(item.unitPrice)
            ? item.unitPrice
            : 0;
        const total =
          typeof item?.total === 'number' && Number.isFinite(item.total)
            ? item.total
            : Number((quantity * unitPrice).toFixed(6));
        return {
          id: item?.id ? String(item.id) : `item-${idx + 1}`,
          description: item?.description ? String(item.description).trim() : '',
          quantity,
          unitPrice,
          total,
        };
      });
      const resolvedAcceptedIds =
        Array.isArray(acceptedTokenIds) && acceptedTokenIds.length > 0
          ? acceptedTokenIds
          : tokenId
            ? [tokenId]
            : [];
      const resolvedNetworkName =
        mode === 'sepolia'
          ? networkName || getNetworkByChainId(chainId)?.name || `Chain ${chainId}`
          : 'Demo Simulation';

      const authoritativeInvoice: Invoice = {
        id: uniqueId,
        businessId: profile.id,
        merchantName: profile.name,
        recipientAddress: profile.settlementAddress,
        customerId: customerRecord.id,
        customerName: customerRecord.name,
        customerEmail: customerRecord.email,
        description: rawInvoice.description!.trim(),
        amount: Number(rawInvoice.amount),
        tokenSymbol,
        tokenAddress,
        tokenId,
        tokenDecimals: typeof tokenDecimals === 'number' ? tokenDecimals : 6,
        tokenVerificationStatus,
        acceptedTokenIds: resolvedAcceptedIds,
        chainId,
        network: resolvedNetworkName,
        status: 'unpaid',
        lineItems,
        notes: rawInvoice.notes?.trim() || undefined,
        dueDate: rawInvoice.dueDate || new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
        paymentMode: mode === 'sepolia' ? 'blockchain' : 'demo',
      };

      await tx.insert(invoices).values({
        id: authoritativeInvoice.id,
        mode,
        businessId: authoritativeInvoice.businessId,
        merchantName: authoritativeInvoice.merchantName ?? null,
        recipientAddress: authoritativeInvoice.recipientAddress ?? null,
        customerId: authoritativeInvoice.customerId,
        customerName: authoritativeInvoice.customerName,
        customerEmail: authoritativeInvoice.customerEmail,
        description: authoritativeInvoice.description,
        amount: authoritativeInvoice.amount,
        tokenSymbol: authoritativeInvoice.tokenSymbol,
        tokenAddress: authoritativeInvoice.tokenAddress,
        tokenId: authoritativeInvoice.tokenId ?? null,
        tokenDecimals: authoritativeInvoice.tokenDecimals ?? null,
        tokenVerificationStatus: authoritativeInvoice.tokenVerificationStatus ?? null,
        acceptedTokenIdsJson: authoritativeInvoice.acceptedTokenIds ?? [],
        chainId: authoritativeInvoice.chainId ?? null,
        network: authoritativeInvoice.network ?? null,
        status: authoritativeInvoice.status,
        lineItemsJson: authoritativeInvoice.lineItems,
        notes: authoritativeInvoice.notes ?? null,
        dueDate: authoritativeInvoice.dueDate,
        createdAt: authoritativeInvoice.createdAt,
        paidAt: null,
        paymentHash: null,
        paymentMode: authoritativeInvoice.paymentMode,
      });

      const nextInvoiced = Math.max(0, customerRecord.totalInvoiced + authoritativeInvoice.amount);
      const nextOutstanding = Math.max(0, nextInvoiced - customerRecord.totalPaid);
      const nextCount = customerRecord.invoiceCount + 1;
      await tx
        .update(customers)
        .set({
          totalInvoiced: nextInvoiced,
          outstanding: nextOutstanding,
          invoiceCount: nextCount,
        })
        .where(eq(customers.id, customerRecord.id));
      customerRecord.totalInvoiced = nextInvoiced;
      customerRecord.outstanding = nextOutstanding;
      customerRecord.invoiceCount = nextCount;

      await tx.insert(notifications).values({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mode,
        title: 'Invoice Created',
        message: `Invoice ${authoritativeInvoice.id} for ${authoritativeInvoice.amount} ${authoritativeInvoice.tokenSymbol} created for ${authoritativeInvoice.customerName}.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'invoice',
      });

      return {
        invoice: authoritativeInvoice,
        customer: customerRecord,
        merchantProfile: profile,
        mode,
      };
    });
  } catch (error) {
    wrapDbError('createInvoiceInDb failed', error);
  }
}

export async function isTxHashAlreadyUsedInDb(txHash: string): Promise<boolean> {
  try {
    const lower = txHash.toLowerCase();
    const [txRows, invRows] = await Promise.all([
      db
        .select({ id: transactions.id })
        .from(transactions)
        .where(sql`lower(${transactions.transactionHash}) = ${lower}`)
        .limit(1),
      db
        .select({ id: invoices.id })
        .from(invoices)
        .where(sql`lower(${invoices.paymentHash}) = ${lower}`)
        .limit(1),
    ]);
    return txRows.length > 0 || invRows.length > 0;
  } catch (error) {
    wrapDbError('isTxHashAlreadyUsedInDb failed', error);
  }
}

export async function settleInvoiceInDb(params: {
  mode: AppMode;
  invoice: Invoice;
  transaction: PaymentRecord;
}): Promise<{ invoice: Invoice; transaction: PaymentRecord }> {
  const { mode, invoice, transaction } = params;
  try {
    return await db.transaction(async (tx) => {
      await tx.insert(transactions).values({
        id: transaction.id,
        mode,
        invoiceId: transaction.invoiceId,
        customerName: transaction.customerName,
        amount: transaction.amount,
        tokenSymbol: transaction.tokenSymbol,
        tokenAddress: transaction.tokenAddress,
        payerAddress: transaction.payerAddress,
        recipientAddress: transaction.recipientAddress,
        chainId: transaction.chainId,
        transactionHash: transaction.transactionHash,
        status: transaction.status,
        paymentMode: transaction.mode,
        submittedAt: transaction.submittedAt,
        confirmedAt: transaction.confirmedAt ?? null,
        blockNumber: transaction.blockNumber ?? null,
        refundedAmount: transaction.refundedAmount,
      });

      const updatedInvoice: Invoice = {
        ...invoice,
        status: 'paid',
        paymentHash: transaction.transactionHash,
        paidAt: transaction.confirmedAt,
      };

      await tx
        .update(invoices)
        .set({
          status: 'paid',
          paymentHash: updatedInvoice.paymentHash ?? null,
          paidAt: updatedInvoice.paidAt ?? null,
        })
        .where(eq(invoices.id, invoice.id));

      const custRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, invoice.customerId))
        .limit(1);
      if (custRows[0]) {
        const nextPaid = Math.max(0, custRows[0].totalPaid + invoice.amount);
        const nextOutstanding = Math.max(0, custRows[0].totalInvoiced - nextPaid);
        await tx
          .update(customers)
          .set({
            totalPaid: nextPaid,
            outstanding: nextOutstanding,
          })
          .where(eq(customers.id, custRows[0].id));
      }

      await tx.insert(notifications).values({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mode,
        title: 'Payment Settled',
        message: `${invoice.amount} ${invoice.tokenSymbol} verified for ${invoice.id}.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'payment',
      });

      return { invoice: updatedInvoice, transaction };
    });
  } catch (error) {
    wrapDbError('settleInvoiceInDb failed', error);
  }
}

export async function updateInvoiceStatusInDb(params: {
  rawId: string;
  status: InvoiceStatus;
  requestedBusinessId?: string;
  requestedMode?: AppMode;
}): Promise<
  | { ok: true; invoice: Invoice; mode: AppMode }
  | { ok: false; statusCode: number; error: string }
> {
  const { rawId, status, requestedBusinessId, requestedMode } = params;
  try {
    const modes: AppMode[] = requestedMode ? [requestedMode] : ['sepolia', 'demo'];
    for (const mode of modes) {
      await ensureModeSeeded(mode);
      const rows = await db
        .select()
        .from(invoices)
        .where(sql`lower(${invoices.id}) = ${rawId.toLowerCase()} AND ${invoices.mode} = ${mode}`)
        .limit(1);

      if (rows[0]) {
        const current = mapInvoiceRow(rows[0]);
        if (requestedBusinessId && current.businessId !== requestedBusinessId) {
          return { ok: false, statusCode: 403, error: 'Unauthorized invoice modification.' };
        }
        if (current.status === 'paid') {
          return {
            ok: false,
            statusCode: 409,
            error: 'Paid invoices are immutable and cannot be modified.',
          };
        }

        const previousStatus = current.status;
        current.status = status;

        await db.transaction(async (tx) => {
          await tx.update(invoices).set({ status }).where(eq(invoices.id, current.id));
          if (status === 'cancelled' && previousStatus !== 'cancelled') {
            const custRows = await tx
              .select()
              .from(customers)
              .where(eq(customers.id, current.customerId))
              .limit(1);
            if (custRows[0]) {
              const nextInvoiced = Math.max(0, custRows[0].totalInvoiced - current.amount);
              const nextOutstanding = Math.max(0, nextInvoiced - custRows[0].totalPaid);
              await tx
                .update(customers)
                .set({
                  totalInvoiced: nextInvoiced,
                  outstanding: nextOutstanding,
                })
                .where(eq(customers.id, custRows[0].id));
            }
          }
        });

        return { ok: true, invoice: current, mode };
      }
    }

    return { ok: false, statusCode: 404, error: `Invoice ${rawId} not found.` };
  } catch (error) {
    wrapDbError('updateInvoiceStatusInDb failed', error);
  }
}

export async function updateProfileInDb(
  mode: AppMode,
  updates: Partial<BusinessProfile>,
  ownerUid?: string
): Promise<BusinessProfile> {
  try {
    await ensureModeSeeded(mode);
    const rows = await db
      .select()
      .from(merchantProfiles)
      .where(eq(merchantProfiles.mode, mode))
      .limit(1);
    const current = rows[0]
      ? mapProfileRow(rows[0])
      : mode === 'sepolia'
        ? { ...DEFAULT_SEPOLIA_PROFILE }
        : { ...DEFAULT_DEMO_PROFILE };

    const safeUpdates: Partial<BusinessProfile> = {};
    if (typeof updates.name === 'string' && updates.name.trim()) {
      safeUpdates.name = updates.name.trim();
    }
    if (typeof updates.email === 'string' && updates.email.trim()) {
      safeUpdates.email = updates.email.trim();
    }
    if (typeof updates.category === 'string' && updates.category.trim()) {
      safeUpdates.category = updates.category.trim();
    }
    if (
      updates.displayCurrency === 'USD' ||
      updates.displayCurrency === 'EUR' ||
      updates.displayCurrency === 'GBP' ||
      updates.displayCurrency === 'CAD'
    ) {
      safeUpdates.displayCurrency = updates.displayCurrency;
    }
    if (typeof updates.preferredToken === 'string' && updates.preferredToken.trim()) {
      safeUpdates.preferredToken = updates.preferredToken.trim() as SupportedTokenSymbol;
    }
    if (typeof updates.settlementAddress === 'string' && updates.settlementAddress.trim()) {
      safeUpdates.settlementAddress = updates.settlementAddress.trim();
    }
    if (Array.isArray(updates.acceptedChainIds)) {
      safeUpdates.acceptedChainIds = updates.acceptedChainIds;
    }
    if (Array.isArray(updates.acceptedTokenIds)) {
      safeUpdates.acceptedTokenIds = updates.acceptedTokenIds;
    }
    if (Array.isArray(updates.customTokens)) {
      safeUpdates.customTokens = updates.customTokens;
    }
    if (typeof updates.defaultChainId === 'number' && Number.isInteger(updates.defaultChainId)) {
      safeUpdates.defaultChainId = updates.defaultChainId;
    }
    if (typeof updates.defaultTokenId === 'string' && updates.defaultTokenId.trim()) {
      safeUpdates.defaultTokenId = updates.defaultTokenId.trim();
    }
    if (typeof updates.testnetMode === 'boolean') {
      safeUpdates.testnetMode = updates.testnetMode;
    }

    const merged: BusinessProfile = {
      ...current,
      ...safeUpdates,
      id: current.id,
      createdAt: current.createdAt,
    };
    const nextOwnerUid = rows[0]?.ownerUid || ownerUid || null;

    const [saved] = await db
      .insert(merchantProfiles)
      .values({
        id: merged.id,
        mode,
        ownerUid: nextOwnerUid,
        name: merged.name,
        email: merged.email,
        category: merged.category,
        displayCurrency: merged.displayCurrency,
        preferredToken: merged.preferredToken,
        settlementAddress: merged.settlementAddress,
        acceptedChainIdsJson: merged.acceptedChainIds ?? [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS],
        acceptedTokenIdsJson: merged.acceptedTokenIds ?? [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS],
        customTokensJson: merged.customTokens ?? [],
        defaultChainId: merged.defaultChainId ?? 11155111,
        defaultTokenId: merged.defaultTokenId ?? 'sepolia:usdc-circle',
        testnetMode: merged.testnetMode,
        createdAt: merged.createdAt,
      })
      .onConflictDoUpdate({
        target: merchantProfiles.id,
        set: {
          ownerUid: nextOwnerUid,
          name: merged.name,
          email: merged.email,
          category: merged.category,
          displayCurrency: merged.displayCurrency,
          preferredToken: merged.preferredToken,
          settlementAddress: merged.settlementAddress,
          acceptedChainIdsJson: merged.acceptedChainIds ?? [...DEFAULT_SEPOLIA_ACCEPTED_CHAIN_IDS],
          acceptedTokenIdsJson: merged.acceptedTokenIds ?? [...DEFAULT_SEPOLIA_ACCEPTED_TOKEN_IDS],
          customTokensJson: merged.customTokens ?? [],
          defaultChainId: merged.defaultChainId ?? 11155111,
          defaultTokenId: merged.defaultTokenId ?? 'sepolia:usdc-circle',
          testnetMode: merged.testnetMode,
        },
      })
      .returning();

    return saved ? mapProfileRow(saved) : merged;
  } catch (error) {
    wrapDbError('updateProfileInDb failed', error);
  }
}

export async function registerMerchantProfileInDb(params: {
  uid: string;
  authEmail: string;
  mode: AppMode;
  updates: Partial<BusinessProfile>;
}): Promise<{ user: { uid: string; email: string }; profile: BusinessProfile }> {
  const { uid, authEmail, mode, updates } = params;
  try {
    const userRow = await getOrCreateUser(uid, authEmail);
    const sanitizedUpdates: Partial<BusinessProfile> = {
      ...updates,
      email: updates.email?.trim() || authEmail,
    };
    const updatedProfile = await updateProfileInDb(mode, sanitizedUpdates, uid);
    return {
      user: { uid: userRow.uid, email: userRow.email },
      profile: updatedProfile,
    };
  } catch (error) {
    wrapDbError('registerMerchantProfileInDb failed', error);
  }
}

export async function createCustomerInDb(
  mode: AppMode,
  customer: Partial<Customer>
): Promise<{ customer: Customer; created: boolean }> {
  try {
    await ensureModeSeeded(mode);
    const email = customer.email!.trim();
    const existing = await db
      .select()
      .from(customers)
      .where(
        sql`${customers.mode} = ${mode} AND (lower(${customers.email}) = ${email.toLowerCase()} OR ${customers.id} = ${customer.id || ''})`
      )
      .limit(1);

    if (existing[0]) {
      return { customer: mapCustomerRow(existing[0]), created: false };
    }

    const savedCustomer: Customer = {
      id: customer.id || `cust-${Date.now().toString().slice(-5)}`,
      name: customer.name!.trim(),
      email,
      company: customer.company?.trim(),
      totalInvoiced: 0,
      totalPaid: 0,
      outstanding: 0,
      invoiceCount: 0,
      createdAt: customer.createdAt || new Date().toISOString(),
    };

    await db.insert(customers).values({
      id: savedCustomer.id,
      mode,
      name: savedCustomer.name,
      email: savedCustomer.email,
      company: savedCustomer.company ?? null,
      totalInvoiced: 0,
      totalPaid: 0,
      outstanding: 0,
      invoiceCount: 0,
      createdAt: savedCustomer.createdAt,
    });

    return { customer: savedCustomer, created: true };
  } catch (error) {
    wrapDbError('createCustomerInDb failed', error);
  }
}

export async function findTransactionByHashInDb(
  mode: AppMode,
  txHash: string
): Promise<PaymentRecord | null> {
  try {
    const rows = await db
      .select()
      .from(transactions)
      .where(
        sql`${transactions.mode} = ${mode} AND lower(${transactions.transactionHash}) = ${txHash.toLowerCase()}`
      )
      .limit(1);
    return rows[0] ? mapTransactionRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('findTransactionByHashInDb failed', error);
  }
}

export async function findPaymentLinkInMode(
  mode: AppMode,
  linkId: string
): Promise<PaymentLink | null> {
  try {
    await ensureModeSeeded(mode);
    const rows = await db
      .select()
      .from(paymentLinks)
      .where(
        sql`${paymentLinks.mode} = ${mode} AND lower(${paymentLinks.id}) = ${linkId.toLowerCase()}`
      )
      .limit(1);
    return rows[0] ? mapPaymentLinkRow(rows[0]) : null;
  } catch (error) {
    wrapDbError('findPaymentLinkInMode failed', error);
  }
}

export async function getMerchantProfileForMode(mode: AppMode): Promise<BusinessProfile> {
  try {
    await ensureModeSeeded(mode);
    const rows = await db
      .select()
      .from(merchantProfiles)
      .where(eq(merchantProfiles.mode, mode))
      .limit(1);
    return rows[0]
      ? mapProfileRow(rows[0])
      : mode === 'sepolia'
        ? { ...DEFAULT_SEPOLIA_PROFILE }
        : { ...DEFAULT_DEMO_PROFILE };
  } catch (error) {
    wrapDbError('getMerchantProfileForMode failed', error);
  }
}

export async function recordTransactionInDb(params: {
  mode: AppMode;
  transaction: PaymentRecord;
  targetLink: PaymentLink | null;
}): Promise<PaymentRecord> {
  const { mode, transaction, targetLink } = params;
  try {
    await db.transaction(async (tx) => {
      await tx.insert(transactions).values({
        id: transaction.id,
        mode,
        invoiceId: transaction.invoiceId,
        customerName: transaction.customerName,
        amount: transaction.amount,
        tokenSymbol: transaction.tokenSymbol,
        tokenAddress: transaction.tokenAddress,
        payerAddress: transaction.payerAddress,
        recipientAddress: transaction.recipientAddress,
        chainId: transaction.chainId,
        transactionHash: transaction.transactionHash,
        status: transaction.status,
        paymentMode: transaction.mode,
        submittedAt: transaction.submittedAt,
        confirmedAt: transaction.confirmedAt ?? null,
        blockNumber: transaction.blockNumber ?? null,
        refundedAmount: transaction.refundedAmount,
      });

      if (targetLink) {
        await tx
          .update(paymentLinks)
          .set({
            timesUsed: targetLink.timesUsed + 1,
            totalCollected: targetLink.totalCollected + transaction.amount,
          })
          .where(eq(paymentLinks.id, targetLink.id));
      }

      await tx.insert(notifications).values({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mode,
        title: 'Payment Settled',
        message: `${transaction.amount} ${transaction.tokenSymbol} received from ${transaction.customerName || 'Customer'}.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'payment',
      });
    });

    return transaction;
  } catch (error) {
    wrapDbError('recordTransactionInDb failed', error);
  }
}

export async function createPaymentLinkInDb(
  mode: AppMode,
  link: PaymentLink
): Promise<PaymentLink> {
  try {
    await ensureModeSeeded(mode);
    const savedLink: PaymentLink = {
      ...link,
      id: await allocateUniquePaymentLinkId(mode, link.id),
      timesUsed: 0,
      totalCollected: 0,
      createdAt: new Date().toISOString(),
    };

    await db.insert(paymentLinks).values({
      id: savedLink.id,
      mode,
      title: savedLink.title,
      description: savedLink.description,
      amount: savedLink.amount,
      allowCustomAmount: savedLink.allowCustomAmount,
      tokenSymbol: savedLink.tokenSymbol,
      invoiceId: savedLink.invoiceId ?? null,
      customerId: savedLink.customerId ?? null,
      expiresAt: savedLink.expiresAt ?? null,
      isActive: savedLink.isActive,
      timesUsed: 0,
      totalCollected: 0,
      createdAt: savedLink.createdAt,
    });

    return savedLink;
  } catch (error) {
    wrapDbError('createPaymentLinkInDb failed', error);
  }
}

export async function togglePaymentLinkInDb(
  mode: AppMode,
  id: string
): Promise<PaymentLink | null> {
  try {
    await ensureModeSeeded(mode);
    const rows = await db
      .select()
      .from(paymentLinks)
      .where(sql`${paymentLinks.mode} = ${mode} AND lower(${paymentLinks.id}) = ${id.toLowerCase()}`)
      .limit(1);
    if (!rows[0]) return null;

    const nextActive = !rows[0].isActive;
    await db
      .update(paymentLinks)
      .set({ isActive: nextActive })
      .where(eq(paymentLinks.id, rows[0].id));

    return { ...mapPaymentLinkRow(rows[0]), isActive: nextActive };
  } catch (error) {
    wrapDbError('togglePaymentLinkInDb failed', error);
  }
}

export async function processRefundInDb(
  mode: AppMode,
  refund: RefundRecord
): Promise<
  | { ok: true; refund: RefundRecord; invoiceId: string }
  | { ok: false; statusCode: number; error: string }
> {
  try {
    await ensureModeSeeded(mode);
    const txRows = await db
      .select()
      .from(transactions)
      .where(sql`${transactions.mode} = ${mode} AND ${transactions.id} = ${refund.paymentId}`)
      .limit(1);

    if (!txRows[0]) {
      return { ok: false, statusCode: 404, error: 'Original payment record not found.' };
    }

    const payment = txRows[0];
    const alreadyRefunded = payment.refundedAmount || 0;
    const remaining = payment.amount - alreadyRefunded;
    if (refund.amount > remaining) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Refund amount exceeds remaining refundable balance.',
      };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(transactions)
        .set({ refundedAmount: alreadyRefunded + refund.amount })
        .where(eq(transactions.id, payment.id));

      await tx.insert(refunds).values({
        id: refund.id,
        mode,
        paymentId: refund.paymentId,
        invoiceId: refund.invoiceId,
        amount: refund.amount,
        tokenSymbol: refund.tokenSymbol,
        reason: refund.reason,
        status: refund.status,
        transactionHash: refund.transactionHash ?? null,
        paymentMode: refund.mode,
        requestedAt: refund.requestedAt,
        completedAt: refund.completedAt ?? null,
      });

      await tx.insert(notifications).values({
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mode,
        title: 'Refund Executed',
        message: `Refund of ${refund.amount} ${payment.tokenSymbol} processed for ${payment.invoiceId}.`,
        timestamp: new Date().toISOString(),
        read: false,
        type: 'refund',
      });
    });

    return { ok: true, refund, invoiceId: payment.invoiceId };
  } catch (error) {
    wrapDbError('processRefundInDb failed', error);
  }
}

export async function markNotificationsReadInDb(mode: AppMode): Promise<void> {
  try {
    await ensureModeSeeded(mode);
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.mode, mode));
  } catch (error) {
    wrapDbError('markNotificationsReadInDb failed', error);
  }
}

export async function clearModeDataInDb(mode: AppMode): Promise<void> {
  try {
    const existingProfiles = await db
      .select({ ownerUid: merchantProfiles.ownerUid })
      .from(merchantProfiles)
      .where(eq(merchantProfiles.mode, mode))
      .limit(1);
    const preservedOwnerUid = existingProfiles[0]?.ownerUid ?? null;

    await db.transaction(async (tx) => {
      await tx.delete(notifications).where(eq(notifications.mode, mode));
      await tx.delete(refunds).where(eq(refunds.mode, mode));
      await tx.delete(transactions).where(eq(transactions.mode, mode));
      await tx.delete(paymentLinks).where(eq(paymentLinks.mode, mode));
      await tx.delete(invoices).where(eq(invoices.mode, mode));
      await tx.delete(customers).where(eq(customers.mode, mode));
      await tx.delete(merchantProfiles).where(eq(merchantProfiles.mode, mode));
    });
    await ensureModeSeeded(mode);
    if (preservedOwnerUid) {
      await db
        .update(merchantProfiles)
        .set({ ownerUid: preservedOwnerUid })
        .where(eq(merchantProfiles.mode, mode));
    }
  } catch (error) {
    wrapDbError(`clearModeDataInDb(${mode}) failed`, error);
  }
}

export type { OnChainVerificationOutput };
