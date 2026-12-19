-- WEYVORA initial PostgreSQL schema migration
-- Idempotent and safe to run repeatedly on empty or partially initialized databases.
-- Never drops tables, truncates data, or deletes existing merchant records.

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL,
  "email" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "users_uid_unique" UNIQUE ("uid")
);

CREATE TABLE IF NOT EXISTS "merchant_profiles" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "owner_uid" text,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "category" text NOT NULL,
  "display_currency" text NOT NULL,
  "preferred_token" text NOT NULL,
  "settlement_address" text NOT NULL,
  "testnet_mode" boolean NOT NULL,
  "created_at" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "customers" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "company" text,
  "total_invoiced" double precision DEFAULT 0 NOT NULL,
  "total_paid" double precision DEFAULT 0 NOT NULL,
  "outstanding" double precision DEFAULT 0 NOT NULL,
  "invoice_count" integer DEFAULT 0 NOT NULL,
  "created_at" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "invoices" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "business_id" text NOT NULL,
  "merchant_name" text,
  "recipient_address" text,
  "customer_id" text NOT NULL,
  "customer_name" text NOT NULL,
  "customer_email" text NOT NULL,
  "description" text NOT NULL,
  "amount" double precision NOT NULL,
  "token_symbol" text NOT NULL,
  "token_address" text NOT NULL,
  "chain_id" integer,
  "network" text,
  "status" text NOT NULL,
  "line_items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notes" text,
  "due_date" text NOT NULL,
  "created_at" text NOT NULL,
  "paid_at" text,
  "payment_hash" text,
  "payment_mode" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "payment_links" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "amount" double precision NOT NULL,
  "allow_custom_amount" boolean NOT NULL,
  "token_symbol" text NOT NULL,
  "invoice_id" text,
  "customer_id" text,
  "expires_at" text,
  "is_active" boolean NOT NULL,
  "times_used" integer DEFAULT 0 NOT NULL,
  "total_collected" double precision DEFAULT 0 NOT NULL,
  "created_at" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "transactions" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "invoice_id" text NOT NULL,
  "customer_name" text NOT NULL,
  "amount" double precision NOT NULL,
  "token_symbol" text NOT NULL,
  "token_address" text NOT NULL,
  "payer_address" text NOT NULL,
  "recipient_address" text NOT NULL,
  "chain_id" integer NOT NULL,
  "transaction_hash" text NOT NULL,
  "status" text NOT NULL,
  "payment_mode" text NOT NULL,
  "submitted_at" text NOT NULL,
  "confirmed_at" text,
  "block_number" integer,
  "refunded_amount" double precision DEFAULT 0 NOT NULL
);

CREATE TABLE IF NOT EXISTS "refunds" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "payment_id" text NOT NULL,
  "invoice_id" text NOT NULL,
  "amount" double precision NOT NULL,
  "token_symbol" text NOT NULL,
  "reason" text NOT NULL,
  "status" text NOT NULL,
  "transaction_hash" text,
  "payment_mode" text NOT NULL,
  "requested_at" text NOT NULL,
  "completed_at" text
);

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" text PRIMARY KEY NOT NULL,
  "mode" text NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "timestamp" text NOT NULL,
  "read" boolean DEFAULT false NOT NULL,
  "type" text NOT NULL
);

-- Upgrade guards for older partial schemas (safe no-ops when columns already exist)
ALTER TABLE "merchant_profiles" ADD COLUMN IF NOT EXISTS "owner_uid" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "merchant_name" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "recipient_address" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "chain_id" integer;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "network" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "line_items_json" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "notes" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "paid_at" text;
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "payment_hash" text;
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "refunded_amount" double precision DEFAULT 0 NOT NULL;

-- Ensure unique constraint on users.uid exists even if table pre-existed without it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'users'
      AND c.contype = 'u'
      AND c.conname = 'users_uid_unique'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'users'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%(uid)%'
  ) THEN
    ALTER TABLE "users" ADD CONSTRAINT "users_uid_unique" UNIQUE ("uid");
  END IF;
END $$;

-- Safe foreign keys matching Drizzle schema (transactions.invoice_id intentionally omitted for PLK-* links)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'merchant_profiles_owner_uid_users_uid_fk'
  ) THEN
    ALTER TABLE "merchant_profiles"
      ADD CONSTRAINT "merchant_profiles_owner_uid_users_uid_fk"
      FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("uid")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_business_id_merchant_profiles_id_fk'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_business_id_merchant_profiles_id_fk"
      FOREIGN KEY ("business_id") REFERENCES "public"."merchant_profiles"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_customer_id_customers_id_fk'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_customer_id_customers_id_fk"
      FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'refunds_payment_id_transactions_id_fk'
  ) THEN
    ALTER TABLE "refunds"
      ADD CONSTRAINT "refunds_payment_id_transactions_id_fk"
      FOREIGN KEY ("payment_id") REFERENCES "public"."transactions"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION;
  END IF;
END $$;

-- Lookup indexes for fast merchant dashboard, checkout, and verification queries
CREATE INDEX IF NOT EXISTS "idx_merchant_profiles_mode" ON "merchant_profiles" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_merchant_profiles_owner_uid" ON "merchant_profiles" USING btree ("owner_uid");
CREATE INDEX IF NOT EXISTS "idx_customers_mode" ON "customers" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_customers_mode_lower_email" ON "customers" USING btree ("mode", lower("email"));
CREATE INDEX IF NOT EXISTS "idx_invoices_mode" ON "invoices" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_invoices_business_id" ON "invoices" USING btree ("business_id");
CREATE INDEX IF NOT EXISTS "idx_invoices_customer_id" ON "invoices" USING btree ("customer_id");
CREATE INDEX IF NOT EXISTS "idx_invoices_lower_id" ON "invoices" USING btree (lower("id"));
CREATE INDEX IF NOT EXISTS "idx_payment_links_mode" ON "payment_links" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_payment_links_lower_id" ON "payment_links" USING btree (lower("id"));
CREATE INDEX IF NOT EXISTS "idx_transactions_mode" ON "transactions" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_transactions_invoice_id" ON "transactions" USING btree ("invoice_id");
CREATE INDEX IF NOT EXISTS "idx_transactions_lower_hash" ON "transactions" USING btree (lower("transaction_hash"));
CREATE INDEX IF NOT EXISTS "idx_refunds_mode" ON "refunds" USING btree ("mode");
CREATE INDEX IF NOT EXISTS "idx_refunds_payment_id" ON "refunds" USING btree ("payment_id");
CREATE INDEX IF NOT EXISTS "idx_notifications_mode" ON "notifications" USING btree ("mode");
