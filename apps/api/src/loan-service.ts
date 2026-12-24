/**
 * Loans. There is no review and no repayment: a loan is paid into the chosen bank account right away.
 * The money and the loan record are saved in ONE database transaction, so neither exists without the other.
 */
import shortid from "shortid";
import { v4 } from "uuid";
import prisma from "./prisma";
import { HttpError } from "./http-error";
import { moveMoneyInTransaction } from "./banktransfer-service";
import { isValidLoanDollars, LOAN_PRODUCT_IDS, LOAN_PRODUCTS, LoanProductId } from "@rwa/shared";

export interface TakeLoanInput {
  product: LoanProductId;
  bankAccountId: string;
  amount: number; // whole dollars, like deposits
}

export const getLoansByUserId = (userId: string) =>
  prisma.loan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });

export const takeLoan = (userId: string, { product, bankAccountId, amount }: TakeLoanInput) =>
  prisma.$transaction(async (tx) => {
    if (!LOAN_PRODUCT_IDS.includes(product)) throw new HttpError(400, "unknown loan product");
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
        amount: transfer.amount,
        annualRateBp,
        createdAt: now,
        modifiedAt: now,
      },
    });
  });
