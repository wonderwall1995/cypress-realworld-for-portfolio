import { LoanProductId } from "./models";

/** The loans a member can take. Used by the API and by the web app. The numbers are made up for the demo. */
export const LOAN_PRODUCTS: Record<
  LoanProductId,
  { name: string; maxDollars: number; annualRateBp: number }
> = {
  mortgage: { name: "주택담보대출", maxDollars: 500_000, annualRateBp: 380 },
  credit: { name: "신용대출", maxDollars: 50_000, annualRateBp: 590 },
  sunshine: { name: "햇살론", maxDollars: 15_000, annualRateBp: 890 },
};

export const LOAN_PRODUCT_IDS = Object.keys(LOAN_PRODUCTS) as LoanProductId[];

/** Whole dollars, from 1 to the most that one loan of this product can be. */
export const isValidLoanDollars = (product: LoanProductId, value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 1 &&
  (value as number) <= LOAN_PRODUCTS[product].maxDollars;

/** 380 -> "3.8%" */
export const formatRate = (annualRateBp: number) => `${annualRateBp / 100}%`;
