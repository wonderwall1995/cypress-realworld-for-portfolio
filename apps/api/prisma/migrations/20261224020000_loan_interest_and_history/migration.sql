-- The products and banks of loans were constants in the code. Now they are rows, with the same values.
CREATE TABLE "public"."loan_products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maxDollars" INTEGER NOT NULL,
    "annualRateBp" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "loan_products_pkey" PRIMARY KEY ("id")
);

INSERT INTO "public"."loan_products" ("id", "name", "maxDollars", "annualRateBp", "sortOrder") VALUES
  ('mortgage', '주택담보대출', 500000, 380, 1),
  ('credit', '신용대출', 50000, 590, 2),
  ('sunshine', '햇살론', 15000, 890, 3);

CREATE TABLE "public"."loan_banks" (
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "loan_banks_pkey" PRIMARY KEY ("name")
);

INSERT INTO "public"."loan_banks" ("name", "sortOrder") VALUES
  ('KP국민은행', 1),
  ('신환은행', 2),
  ('우리들은행', 3),
  ('하라은행', 4),
  ('카카우뱅크', 5);

-- A new product is a new row, so the product of a loan cannot stay an enum.
ALTER TABLE "public"."loans" ALTER COLUMN "product" TYPE TEXT USING "product"::text;
DROP TYPE "public"."LoanProduct";

ALTER TABLE "public"."loans"
  ADD CONSTRAINT "loans_product_fkey" FOREIGN KEY ("product") REFERENCES "public"."loan_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "loans_bankName_fkey" FOREIGN KEY ("bankName") REFERENCES "public"."loan_banks"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Loans from before were taken without interest and stay so. Their term is the shortest one.
ALTER TABLE "public"."loans"
  ADD COLUMN "termMonths" INTEGER,
  ADD COLUMN "interest" INTEGER;
UPDATE "public"."loans" SET "termMonths" = 12, "interest" = 0;
ALTER TABLE "public"."loans"
  ALTER COLUMN "termMonths" SET NOT NULL,
  ALTER COLUMN "interest" SET NOT NULL;

-- Repayments from before this table cannot be told apart from other withdrawals, so they have no row.
CREATE TABLE "public"."loan_repayments" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "bankTransferId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "interest" INTEGER NOT NULL,
    "principal" INTEGER NOT NULL,
    "remainingAfter" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loan_repayments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "loan_repayments_loanId_idx" ON "public"."loan_repayments"("loanId");

ALTER TABLE "public"."loan_repayments"
  ADD CONSTRAINT "loan_repayments_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "public"."loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
