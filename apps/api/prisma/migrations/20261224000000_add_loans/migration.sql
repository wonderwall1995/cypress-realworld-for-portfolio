-- CreateEnum
CREATE TYPE "public"."LoanProduct" AS ENUM ('mortgage', 'credit', 'sunshine');

-- CreateTable
CREATE TABLE "public"."loans" (
    "id" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "bankTransferId" TEXT NOT NULL,
    "product" "public"."LoanProduct" NOT NULL,
    "amount" INTEGER NOT NULL,
    "annualRateBp" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "modifiedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loans_uuid_key" ON "public"."loans"("uuid");

-- CreateIndex
CREATE INDEX "loans_userId_idx" ON "public"."loans"("userId");
