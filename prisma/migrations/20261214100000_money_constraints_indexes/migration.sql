-- Money is stored as an exact decimal, never as a floating point number.
-- Existing doubles are rounded to cents on the way in.
ALTER TABLE "transactions"
  ALTER COLUMN "amount" SET DATA TYPE DECIMAL(18,2) USING ROUND("amount"::numeric, 2);

-- Rows inserted outside Prisma still get a creation time.
ALTER TABLE "transactions"
  ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

-- Idempotency key for client retries of deposit / withdraw / transfer.
ALTER TABLE "transactions" ADD COLUMN "idempotency_key" TEXT;
CREATE UNIQUE INDEX "transactions_idempotency_key_key" ON "transactions"("idempotency_key");

-- `Query.user(name)` must resolve to one user.
CREATE UNIQUE INDEX "users_name_key" ON "users"("name");

-- Foreign keys used by every balance, statement and statistics query.
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");
CREATE INDEX "transactions_account_from_idx" ON "transactions"("account_from");
CREATE INDEX "transactions_account_to_idx" ON "transactions"("account_to");
CREATE INDEX "transactions_parent_id_idx" ON "transactions"("parent_id");

-- Invariants the application must never be able to break.
ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "transactions_has_account" CHECK ("account_from" IS NOT NULL OR "account_to" IS NOT NULL),
  ADD CONSTRAINT "transactions_distinct_accounts" CHECK ("account_from" <> "account_to");

-- The seed migration inserted rows with explicit ids, which does not advance
-- the SERIAL sequences; without this the first INSERT fails with a duplicate
-- primary key.
SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX("id") FROM "users"), 0) + 1, false);
SELECT setval(pg_get_serial_sequence('accounts', 'id'), COALESCE((SELECT MAX("id") FROM "accounts"), 0) + 1, false);
SELECT setval(pg_get_serial_sequence('transactions', 'id'), COALESCE((SELECT MAX("id") FROM "transactions"), 0) + 1, false);
