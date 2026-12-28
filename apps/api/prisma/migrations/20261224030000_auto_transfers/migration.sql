-- Money that moves by itself on a day of every month: to another member, or to repay a loan.
CREATE TYPE "public"."AutoTransferKind" AS ENUM ('transfer', 'loan');
CREATE TYPE "public"."AutoTransferStatus" AS ENUM ('active', 'canceled', 'finished');
CREATE TYPE "public"."AutoTransferRunStatus" AS ENUM ('completed', 'failed');

CREATE TABLE "public"."auto_transfers" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "public"."AutoTransferKind" NOT NULL,
    "fromAccountId" TEXT NOT NULL,
    "receiverId" TEXT,
    "toAccountId" TEXT,
    "loanId" TEXT,
    "amount" INTEGER NOT NULL,
    "dayOfMonth" INTEGER NOT NULL,
    "memo" TEXT NOT NULL,
    "status" "public"."AutoTransferStatus" NOT NULL DEFAULT 'active',
    "nextRunOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifiedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_transfers_pkey" PRIMARY KEY ("id"),
    -- each kind has its own target, and only an active one has a next day (Prisma cannot express these)
    CONSTRAINT "auto_transfers_target_check" CHECK (
      ("kind" = 'transfer' AND "receiverId" IS NOT NULL AND "toAccountId" IS NOT NULL AND "loanId" IS NULL)
      OR ("kind" = 'loan' AND "loanId" IS NOT NULL AND "receiverId" IS NULL AND "toAccountId" IS NULL)
    ),
    CONSTRAINT "auto_transfers_next_check" CHECK (("status" = 'active') = ("nextRunOn" IS NOT NULL)),
    CONSTRAINT "auto_transfers_day_check" CHECK ("dayOfMonth" BETWEEN 1 AND 31)
);

CREATE INDEX "auto_transfers_userId_idx" ON "public"."auto_transfers"("userId");
CREATE INDEX "auto_transfers_nextRunOn_idx" ON "public"."auto_transfers"("nextRunOn");

ALTER TABLE "public"."auto_transfers"
  ADD CONSTRAINT "auto_transfers_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "public"."loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "public"."auto_transfer_runs" (
    "id" TEXT NOT NULL,
    "autoTransferId" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "public"."AutoTransferRunStatus" NOT NULL,
    "reason" TEXT,
    "transactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_transfer_runs_pkey" PRIMARY KEY ("id")
);

-- the same day can never be paid twice
CREATE UNIQUE INDEX "auto_transfer_runs_autoTransferId_dueOn_key" ON "public"."auto_transfer_runs"("autoTransferId", "dueOn");

ALTER TABLE "public"."auto_transfer_runs"
  ADD CONSTRAINT "auto_transfer_runs_autoTransferId_fkey" FOREIGN KEY ("autoTransferId") REFERENCES "public"."auto_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
