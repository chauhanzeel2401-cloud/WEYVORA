-- WEYVORA multi-stablecoin & network-aware payment configuration migration
-- Strictly additive and idempotent: never drops tables, truncates data, or modifies existing invoice snapshots destructively.

ALTER TABLE "merchant_profiles"
  ADD COLUMN IF NOT EXISTS "accepted_chain_ids_json" jsonb DEFAULT '[11155111]'::jsonb NOT NULL;

ALTER TABLE "merchant_profiles"
  ADD COLUMN IF NOT EXISTS "accepted_token_ids_json" jsonb DEFAULT '["sepolia:usdt-tether","sepolia:usdt-aave","sepolia:usdc-circle","sepolia:dai-aave","sepolia:eth-native"]'::jsonb NOT NULL;

ALTER TABLE "merchant_profiles"
  ADD COLUMN IF NOT EXISTS "custom_tokens_json" jsonb DEFAULT '[]'::jsonb NOT NULL;

ALTER TABLE "merchant_profiles"
  ADD COLUMN IF NOT EXISTS "default_chain_id" integer DEFAULT 11155111 NOT NULL;

ALTER TABLE "merchant_profiles"
  ADD COLUMN IF NOT EXISTS "default_token_id" text DEFAULT 'sepolia:usdc-circle' NOT NULL;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "token_id" text;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "token_decimals" integer;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "token_verification_status" text;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "accepted_token_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL;

-- Safely backfill nullable snapshot fields ONLY where currently NULL, matching existing contract addresses strictly
UPDATE "invoices"
SET "token_decimals" = CASE
  WHEN lower("token_address") IN (
    '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238',
    '0xaa8e23fb1079ea71e0a56f48a2aa51851d8433d0',
    '0xd077a400968890eacc75cdc901f0356c943e4fdb',
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    '0xdac17f958d2ee523a2206206994597c13d831ec7'
  ) THEN 6
  ELSE 18
END
WHERE "token_decimals" IS NULL;

UPDATE "invoices"
SET "chain_id" = 11155111
WHERE "chain_id" IS NULL;
