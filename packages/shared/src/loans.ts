/** Rules for loans, used by the API and by the web app. The products and banks themselves are in the database. */

/** How long a loan can run, in months. */
export const LOAN_TERMS_MONTHS = [12, 24, 36];

/** Whole dollars, from 1 to the most one loan of the product can be. */
export const isValidLoanDollars = (maxDollars: number, value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= maxDollars;

/** Whole dollars, from 1 to what is still owed. */
export const isValidRepaymentDollars = (remainingCents: number, value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) * 100 <= remainingCents;

/**
 * The interest of the whole term: principal x yearly rate x years, fixed when the loan is taken.
 * Rounded up to whole dollars, because repayments are whole dollars. In cents, like every stored amount.
 */
export const loanInterestCents = (dollars: number, annualRateBp: number, termMonths: number) =>
  Math.ceil((dollars * annualRateBp * termMonths) / (10_000 * 12)) * 100;

/** 380 -> "3.8%" */
export const formatRate = (annualRateBp: number) => `${annualRateBp / 100}%`;
