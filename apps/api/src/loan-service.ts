/**
 * Loans. There is no review and no interest: a loan is paid into the chosen bank account right away, and a loan
 * account at the chosen bank holds the debt until it is repaid.
 * The money and the loan record change in ONE database transaction, so neither changes without the other.
 */
import { randomInt } from "crypto";
import shortid from "shortid";
import { v4 } from "uuid";
import prisma from "./prisma";
import { HttpError } from "./http-error";
import { lockUsers } from "./account-money";
import { moveMoneyInTransaction } from "./banktransfer-service";
import {
  isValidLoanDollars,
  isValidRepaymentDollars,
  LOAN_BANKS,
  LOAN_PRODUCT_IDS,
  LOAN_PRODUCTS,
  LoanProductId,
} from "@rwa/shared";

export interface TakeLoanInput {
  product: LoanProductId;
  bankName: string; // where the loan account is made
  bankAccountId: string;
  amount: number; // whole dollars, like deposits
}

export const getLoansByUserId = (userId: string) =>
  prisma.loan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });

export const takeLoan = (
  userId: string,
  { product, bankName, bankAccountId, amount }: TakeLoanInput
) =>
  prisma.$transaction(async (tx) => {
    if (!LOAN_PRODUCT_IDS.includes(product)) throw new HttpError(400, "unknown loan product");
    if (!LOAN_BANKS.includes(bankName)) throw new HttpError(400, "unknown loan bank");
    const { maxDollars, annualRateBp } = LOAN_PRODUCTS[product];
    if (!isValidLoanDollars(product, amount)) {
      throw new HttpError(400, `loan amount must be from 1 to ${maxDollars} whole dollars`);
    }

    const transfer = await moveMoneyInTransaction(tx, userId, {
      bankAccountId,
      amount,
      type: "deposit",
    });
    const now = new Date();
    return tx.loan.create({
      data: {
        id: shortid(),
        uuid: v4(),
        userId,
        bankAccountId,
        bankTransferId: transfer.id,
        product,
        bankName,
        accountNumber: String(randomInt(1e12)).padStart(12, "0"),
        amount: transfer.amount,
        remaining: transfer.amount,
        annualRateBp,
        createdAt: now,
        modifiedAt: now,
      },
    });
  });

export interface RepayLoanInput {
  bankAccountId: string; // the account that pays
  amount: number; // whole dollars
}

export const repayLoan = (
  userId: string,
  loanId: string,
  { bankAccountId, amount }: RepayLoanInput
) =>
  prisma.$transaction(async (tx) => {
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
    const remaining = loan.remaining - transfer.amount;
    const now = new Date();
    return tx.loan.update({
      where: { id: loan.id },
      data: { remaining, repaidAt: remaining === 0 ? now : null, modifiedAt: now },
    });
  });
