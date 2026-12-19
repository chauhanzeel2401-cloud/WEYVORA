/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConnectionInfo, pool } from '../../../src/db/index.ts';
import { ensureModeSeeded } from '../schema/ledgerStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_SQL_PATHS = [
  path.resolve(__dirname, '../../../drizzle/0000_initial_schema.sql'),
  path.resolve(__dirname, '../../../drizzle/0001_multi_stablecoin_registry.sql'),
];

const REQUIRED_COLUMNS: Record<string, string[]> = {
  users: ['id', 'uid', 'email', 'created_at'],
  merchant_profiles: [
    'id',
    'mode',
    'owner_uid',
    'name',
    'email',
    'category',
    'display_currency',
    'preferred_token',
    'settlement_address',
    'accepted_chain_ids_json',
    'accepted_token_ids_json',
    'custom_tokens_json',
    'default_chain_id',
    'default_token_id',
    'testnet_mode',
    'created_at',
  ],
  customers: [
    'id',
    'mode',
    'name',
    'email',
    'company',
    'total_invoiced',
    'total_paid',
    'outstanding',
    'invoice_count',
    'created_at',
  ],
  invoices: [
    'id',
    'mode',
    'business_id',
    'merchant_name',
    'recipient_address',
    'customer_id',
    'customer_name',
    'customer_email',
    'description',
    'amount',
    'token_symbol',
    'token_address',
    'token_id',
    'token_decimals',
    'token_verification_status',
    'accepted_token_ids_json',
    'chain_id',
    'network',
    'status',
    'line_items_json',
    'notes',
    'due_date',
    'created_at',
    'paid_at',
    'payment_hash',
    'payment_mode',
  ],
  payment_links: [
    'id',
    'mode',
    'title',
    'description',
    'amount',
    'allow_custom_amount',
    'token_symbol',
    'invoice_id',
    'customer_id',
    'expires_at',
    'is_active',
    'times_used',
    'total_collected',
    'created_at',
  ],
  transactions: [
    'id',
    'mode',
    'invoice_id',
    'customer_name',
    'amount',
    'token_symbol',
    'token_address',
    'payer_address',
    'recipient_address',
    'chain_id',
    'transaction_hash',
    'status',
    'payment_mode',
    'submitted_at',
    'confirmed_at',
    'block_number',
    'refunded_amount',
  ],
  refunds: [
    'id',
    'mode',
    'payment_id',
    'invoice_id',
    'amount',
    'token_symbol',
    'reason',
    'status',
    'transaction_hash',
    'payment_mode',
    'requested_at',
    'completed_at',
  ],
  notifications: ['id', 'mode', 'title', 'message', 'timestamp', 'read', 'type'],
};

const REQUIRED_TABLES = Object.keys(REQUIRED_COLUMNS);

export interface SchemaInspection {
  existingTables: string[];
  missingTables: string[];
  missingColumns: Array<{ table: string; column: string }>;
  isReady: boolean;
}

async function waitForDatabase(maxAttempts = 5): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[WEYVORA DB] Connection attempt ${attempt}/${maxAttempts} failed: ${msg}`
      );
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to establish PostgreSQL connection.');
}

export async function inspectDatabaseSchema(): Promise<SchemaInspection> {
  const { rows } = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'`
  );

  const tableColumnMap = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!tableColumnMap.has(row.table_name)) {
      tableColumnMap.set(row.table_name, new Set());
    }
    tableColumnMap.get(row.table_name)!.add(row.column_name);
  }

  const existingTables = Array.from(tableColumnMap.keys()).sort();
  const missingTables: string[] = [];
  const missingColumns: Array<{ table: string; column: string }> = [];

  for (const table of REQUIRED_TABLES) {
    const cols = tableColumnMap.get(table);
    if (!cols) {
      missingTables.push(table);
      continue;
    }
    for (const requiredCol of REQUIRED_COLUMNS[table]) {
      if (!cols.has(requiredCol)) {
        missingColumns.push({ table, column: requiredCol });
      }
    }
  }

  return {
    existingTables,
    missingTables,
    missingColumns,
    isReady: missingTables.length === 0 && missingColumns.length === 0,
  };
}

let initPromise: Promise<SchemaInspection> | null = null;

export async function initializeDatabase(options?: {
  seedDefaults?: boolean;
}): Promise<SchemaInspection> {
  const seedDefaults = options?.seedDefaults !== false;

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const info = getConnectionInfo();
    if (info.source === 'unconfigured') {
      throw new Error(
        'PostgreSQL is not configured. Set DATABASE_URL (recommended on Render) or SQL_HOST, SQL_USER, SQL_PASSWORD, and SQL_DB_NAME.'
      );
    }

    console.log(
      `[WEYVORA DB] Initializing PostgreSQL via ${info.source} (host=${info.host}, db=${info.database}, ssl=${info.ssl})`
    );

    await waitForDatabase(5);

    const before = await inspectDatabaseSchema();
    if (!before.isReady) {
      console.log(
        `[WEYVORA DB] Missing schema objects detected (tables=[${before.missingTables.join(', ') || 'none'}], columns=[${before.missingColumns.map((c) => `${c.table}.${c.column}`).join(', ') || 'none'}]). Applying idempotent migration...`
      );

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const sqlPath of MIGRATION_SQL_PATHS) {
          const migrationSql = await fs.readFile(sqlPath, 'utf8');
          await client.query(migrationSql);
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.error('[WEYVORA DB] Failed to apply PostgreSQL schema migration:', err);
        throw err;
      } finally {
        client.release();
      }
    }

    const after = await inspectDatabaseSchema();
    if (!after.isReady) {
      const missingDetails = [
        after.missingTables.length ? `tables: ${after.missingTables.join(', ')}` : '',
        after.missingColumns.length
          ? `columns: ${after.missingColumns.map((c) => `${c.table}.${c.column}`).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('; ');
      throw new Error(
        `PostgreSQL schema verification failed after migration (${missingDetails}).`
      );
    }

    if (seedDefaults) {
      // Idempotent seeding: only inserts defaults if a mode has zero merchant_profiles rows.
      await ensureModeSeeded('demo');
      await ensureModeSeeded('sepolia');
    }

    console.log(
      `[WEYVORA DB] PostgreSQL schema ready (${REQUIRED_TABLES.length}/${REQUIRED_TABLES.length} tables verified).`
    );
    return after;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}
