/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export interface DbConnectionInfo {
  source: 'DATABASE_URL' | 'SQL_HOST' | 'PGHOST' | 'unconfigured';
  host: string;
  port: number;
  database: string;
  ssl: boolean;
}

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('/')
  );
}

function shouldUseSsl(hostname: string, urlSslMode?: string | null): boolean {
  const explicitSsl = process.env['DB_SSL']?.trim().toLowerCase();
  if (explicitSsl === 'true' || explicitSsl === '1' || explicitSsl === 'require') {
    return true;
  }
  if (explicitSsl === 'false' || explicitSsl === '0' || explicitSsl === 'disable') {
    return false;
  }

  const pgSslMode = (urlSslMode || process.env['PGSSLMODE'] || '').trim().toLowerCase();
  if (pgSslMode === 'disable') return false;
  if (pgSslMode === 'require' || pgSslMode === 'verify-ca' || pgSslMode === 'verify-full') {
    return true;
  }

  if (!hostname || isLocalHostname(hostname)) {
    return false;
  }

  // Render external PostgreSQL hostnames (*.render.com) and common managed Postgres require SSL.
  const lower = hostname.toLowerCase();
  if (
    lower.includes('.render.com') ||
    lower.includes('.neon.tech') ||
    lower.includes('.supabase.') ||
    lower.includes('.amazonaws.com') ||
    lower.includes('.azure.com') ||
    lower.includes('.railway.app')
  ) {
    return true;
  }

  return false;
}

export function resolvePoolConfig(): { poolConfig: PoolConfig; info: DbConnectionInfo } {
  const databaseUrl = process.env['DATABASE_URL']?.trim();
  if (databaseUrl) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(databaseUrl);
    } catch {
      throw new Error('DATABASE_URL is invalid. Please provide a valid PostgreSQL connection URL.');
    }

    const hostname = parsed.hostname;
    const port = parsed.port ? Number(parsed.port) : 5432;
    const database = parsed.pathname.replace(/^\/+/, '') || 'postgres';
    const useSsl = shouldUseSsl(hostname, parsed.searchParams.get('sslmode'));

    return {
      poolConfig: {
        connectionString: databaseUrl,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: Number(process.env['DB_POOL_MAX']) || 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      },
      info: {
        source: 'DATABASE_URL',
        host: hostname || 'unknown',
        port: Number.isFinite(port) ? port : 5432,
        database,
        ssl: useSsl,
      },
    };
  }

  const sqlHost = process.env['SQL_HOST']?.trim();
  if (sqlHost) {
    const port = Number(process.env['SQL_PORT'] || process.env['PGPORT'] || 5432);
    const database = process.env['SQL_DB_NAME']?.trim() || process.env['PGDATABASE']?.trim() || '';
    const useSsl = shouldUseSsl(sqlHost);

    return {
      poolConfig: {
        host: sqlHost,
        port: Number.isFinite(port) ? port : 5432,
        user: process.env['SQL_USER']?.trim(),
        password: process.env['SQL_PASSWORD'],
        database,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: Number(process.env['DB_POOL_MAX']) || 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      },
      info: {
        source: 'SQL_HOST',
        host: sqlHost.startsWith('/') ? 'unix-socket' : sqlHost,
        port: Number.isFinite(port) ? port : 5432,
        database,
        ssl: useSsl,
      },
    };
  }

  const pgHost = process.env['PGHOST']?.trim();
  if (pgHost) {
    const port = Number(process.env['PGPORT'] || 5432);
    const database = process.env['PGDATABASE']?.trim() || '';
    const useSsl = shouldUseSsl(pgHost);

    return {
      poolConfig: {
        host: pgHost,
        port: Number.isFinite(port) ? port : 5432,
        user: process.env['PGUSER']?.trim(),
        password: process.env['PGPASSWORD'],
        database,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: Number(process.env['DB_POOL_MAX']) || 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      },
      info: {
        source: 'PGHOST',
        host: pgHost.startsWith('/') ? 'unix-socket' : pgHost,
        port: Number.isFinite(port) ? port : 5432,
        database,
        ssl: useSsl,
      },
    };
  }

  return {
    poolConfig: {
      max: 10,
      connectionTimeoutMillis: 15000,
    },
    info: {
      source: 'unconfigured',
      host: 'unset',
      port: 5432,
      database: 'unset',
      ssl: false,
    },
  };
}

export function getConnectionInfo(): DbConnectionInfo {
  return resolvePoolConfig().info;
}

export function createPool(): Pool {
  if (!global._postgresPool) {
    const { poolConfig } = resolvePoolConfig();
    global._postgresPool = new Pool(poolConfig);

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
}

export const pool = createPool();
export const db = drizzle(pool, { schema });
