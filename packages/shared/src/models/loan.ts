export type LoanProductId = "mortgage" | "credit" | "sunshine";

export interface Loan {
  id: string;
  uuid: string;
  userId: string;
  bankAccountId: string; // the account the money was paid into
  bankTransferId: string; // the deposit that paid it out
  product: LoanProductId;
  amount: number; // cents
  annualRateBp: number; // yearly interest rate when the loan was taken, 1/100 of a percent (380 = 3.8%)
  createdAt: Date;
  modifiedAt: Date;
}
