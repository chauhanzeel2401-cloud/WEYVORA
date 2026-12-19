import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL']?.trim();
const sqlHost = process.env['SQL_HOST']?.trim() || process.env['PGHOST']?.trim();
const sqlPort = Number(process.env['SQL_PORT'] || process.env['PGPORT'] || 5432);
const sqlDbName = process.env['SQL_DB_NAME']?.trim() || process.env['PGDATABASE']?.trim();
const user =
  process.env['SQL_ADMIN_USER']?.trim() ||
  process.env['SQL_USER']?.trim() ||
  process.env['PGUSER']?.trim();
const password =
  process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'] || process.env['PGPASSWORD'];

function resolveSsl(host: string, urlSslMode?: string | null): boolean | { rejectUnauthorized: false } {
  const explicit = process.env['DB_SSL']?.trim().toLowerCase();
  if (explicit === 'true' || explicit === '1' || explicit === 'require') {
    return { rejectUnauthorized: false };
  }
  if (explicit === 'false' || explicit === '0' || explicit === 'disable') {
    return false;
  }
  const pgSslMode = (urlSslMode || process.env['PGSSLMODE'] || '').trim().toLowerCase();
  if (pgSslMode === 'disable') return false;
  if (pgSslMode === 'require' || pgSslMode === 'verify-ca' || pgSslMode === 'verify-full') {
    return { rejectUnauthorized: false };
  }
  const lower = host.toLowerCase();
  if (
    lower.includes('.render.com') ||
    lower.includes('.neon.tech') ||
    lower.includes('.supabase.') ||
    lower.includes('.amazonaws.com') ||
    lower.includes('.azure.com') ||
    lower.includes('.railway.app')
  ) {
    return { rejectUnauthorized: false };
  }
  return false;
}

if (!databaseUrl) {
  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) {
    throw new Error('DATABASE_URL or SQL_DB_NAME must be set in environment variables.');
  }
  if (!user) {
    throw new Error(
      'DATABASE_URL or SQL_ADMIN_USER / SQL_USER must be set in environment variables.'
    );
  }
  if (!password) {
    throw new Error(
      'DATABASE_URL or SQL_ADMIN_PASSWORD / SQL_PASSWORD must be set in environment variables.'
    );
  }
}

export default defineConfig({
  schema: './backend/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? {
        url: databaseUrl,
      }
    : {
        host: sqlHost!,
        port: Number.isFinite(sqlPort) ? sqlPort : 5432,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl: resolveSsl(sqlHost!),
      },
  verbose: true,
});
