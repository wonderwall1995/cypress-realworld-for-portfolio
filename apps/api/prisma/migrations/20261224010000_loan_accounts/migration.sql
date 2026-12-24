-- A loan is now an account at a bank that holds the debt.
ALTER TABLE "public"."loans"
  ADD COLUMN "bankName" TEXT,
  ADD COLUMN "accountNumber" TEXT,
  ADD COLUMN "remaining" INTEGER,
  ADD COLUMN "repaidAt" TIMESTAMP(3);

-- Loans from before had no bank and could not be repaid: give them one, with the whole amount still owed.
UPDATE "public"."loans" SET
  "bankName" = 'KP국민은행',
  "accountNumber" = lpad(floor(random() * 1000000000000)::bigint::text, 12, '0'),
  "remaining" = "amount";

ALTER TABLE "public"."loans"
  ALTER COLUMN "bankName" SET NOT NULL,
  ALTER COLUMN "accountNumber" SET NOT NULL,
  ALTER COLUMN "remaining" SET NOT NULL;
