/**
 * Loans. There is no review: a loan is paid into the chosen bank account right away, and a loan account at the
 * chosen bank holds the debt (principal and the interest of the whole term) until it is repaid.
 * The money and the loan records change in ONE database transaction, so neither changes without the other.
 */
import { randomInt } from "crypto";
import shortid from "shortid";
import { v4 } from "uuid";
import prisma, { DbClient } from "./prisma";
import { HttpError } from "./http-error";
import { lockUsers } from "./account-money";
import { moveMoneyInTransaction } from "./banktransfer-service";
import {
  isValidLoanDollars,
  isValidRepaymentDollars,
  LOAN_TERMS_MONTHS,
  loanInterestCents,
} from "@rwa/shared";

/** What a member can choose from. */
export const getLoanOptions = async () => {
  const [products, banks] = await Promise.all([
    prisma.loanProduct.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.loanBank.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return { products, banks };
};

export const getLoansByUserId = (userId: string) =>
  prisma.loan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });

export interface TakeLoanInput {
  product: string;
  bankName: string; // where the loan account is made
  termMonths: number;
  bankAccountId: string;
  amount: number; // whole dollars, like deposits
}

export const takeLoan = (
  userId: string,
  { product: productId, bankName, termMonths, bankAccountId, amount }: TakeLoanInput
) =>
  prisma.$transaction(async (tx) => {
    const product = await tx.loanProduct.findUnique({ where: { id: productId } });
    if (!product) throw new HttpError(400, "unknown loan product");
    const bank = await tx.loanBank.findUnique({ where: { name: bankName } });
    if (!bank) throw new HttpError(400, "unknown loan bank");
    if (!LOAN_TERMS_MONTHS.includes(termMonths)) throw new HttpError(400, "unknown loan term");
    if (!isValidLoanDollars(product.maxDollars, amount)) {
      throw new HttpError(400, `loan amount must be from 1 to ${product.maxDollars} whole dollars`);
    }

    const transfer = await moveMoneyInTransaction(tx, userId, {
      bankAccountId,
      amount,
      type: "deposit",
    });
    const interest = loanInterestCents(amount, product.annualRateBp, termMonths);
    const now = new Date();
    return tx.loan.create({
      data: {
        id: shortid(),
        uuid: v4(),
        userId,
        bankAccountId,
        bankTransferId: transfer.id,
        product: product.id,
        bankName: bank.name,
        accountNumber: String(randomInt(1e12)).padStart(12, "0"),
        amount: transfer.amount,
        termMonths,
        annualRateBp: product.annualRateBp,
        interest,
        remaining: transfer.amount + interest,
        createdAt: now,
        modifiedAt: now,
      },
    });
  });

export interface RepayLoanInput {
  bankAccountId: string; // the account that pays
  amount: number; // whole dollars
}

/** Pays a part or all of what is owed. The interest is paid first, then the principal. */
export const repayLoan = (userId: string, loanId: string, input: RepayLoanInput) =>
  prisma.$transaction((tx) => repayLoanInTransaction(tx, userId, loanId, input));

/** Same as repayLoan, but inside a database transaction the caller already opened. */
export const repayLoanInTransaction = async (
  tx: DbClient,
  userId: string,
  loanId: string,
  { bankAccountId, amount }: RepayLoanInput
) => {
  // first, so two repayments at the same moment cannot both read the same debt
  await lockUsers(tx, [userId]);
  // someone else's loan looks the same as one that does not exist
  const loan = await tx.loan.findFirst({ where: { id: loanId, userId } });
  if (!loan) throw new HttpError(404, "loan not found");
  if (loan.remaining === 0) throw new HttpError(400, "this loan is already repaid");
  if (!isValidRepaymentDollars(loan.remaining, amount)) {
    throw new HttpError(
      400,
      `repayment amount must be from 1 to ${loan.remaining / 100} whole dollars`
    );
  }

  const transfer = await moveMoneyInTransaction(tx, userId, {
    bankAccountId,
    amount,
    type: "withdrawal",
  });
  const paidBefore = loan.amount + loan.interest - loan.remaining;
  const interest = Math.min(transfer.amount, Math.max(0, loan.interest - paidBefore));
  const remaining = loan.remaining - transfer.amount;
  const now = new Date();
  await tx.loanRepayment.create({
    data: {
      id: shortid(),
      loanId: loan.id,
      bankAccountId,
      bankTransferId: transfer.id,
      amount: transfer.amount,
      interest,
      principal: transfer.amount - interest,
      remainingAfter: remaining,
      createdAt: now,
    },
  });
  if (remaining === 0) {
    // nothing is left for the automatic transfers of this loan
    await tx.autoTransfer.updateMany({
      where: { loanId: loan.id, status: "active" },
      data: { status: "finished", nextRunOn: null, modifiedAt: now },
    });
  }
  return tx.loan.update({
    where: { id: loan.id },
    data: { remaining, repaidAt: remaining === 0 ? now : null, modifiedAt: now },
  });
};

/** The repayments of one of my loans, the newest first. */
export const getLoanRepayments = async (userId: string, loanId: string) => {
  const loan = await prisma.loan.findFirst({ where: { id: loanId, userId } });
  if (!loan) throw new HttpError(404, "loan not found");
  return prisma.loanRepayment.findMany({ where: { loanId }, orderBy: { createdAt: "desc" } });
};
