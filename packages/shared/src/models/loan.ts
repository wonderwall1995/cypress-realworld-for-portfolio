export interface LoanProduct {
  id: string;
  name: string;
  maxDollars: number; // the most one loan can be
  annualRateBp: number; // yearly interest rate, 1/100 of a percent (380 = 3.8%)
}

export interface LoanBank {
  name: string;
}

export interface Loan {
  id: string;
  uuid: string;
  userId: string;
  bankAccountId: string; // the account the money was paid into
  bankTransferId: string; // the deposit that paid it out
  product: string; // LoanProduct id
  bankName: string; // where the loan account is
  accountNumber: string; // of the loan account
  amount: number; // cents borrowed (the principal)
  termMonths: number;
  annualRateBp: number; // the product's rate when the loan was taken
  interest: number; // cents, the interest of the whole term
  remaining: number; // cents still owed, principal and interest; 0: repaid
  repaidAt: Date | null;
  createdAt: Date;
  modifiedAt: Date;
}

export interface LoanRepayment {
  id: string;
  loanId: string;
  bankAccountId: string; // the account that paid
  bankTransferId: string; // the withdrawal that paid it
  amount: number; // cents, interest + principal
  interest: number;
  principal: number;
  remainingAfter: number; // cents still owed after it
  createdAt: Date;
}
