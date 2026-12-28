export type AutoTransferKind = "transfer" | "loan";
export type AutoTransferStatus = "active" | "canceled" | "finished"; // finished: the loan is repaid

export interface AutoTransfer {
  id: string;
  kind: AutoTransferKind;
  fromAccountId: string;
  receiverId: string | null; // kind "transfer"
  toAccountId: string | null; // kind "transfer"
  loanId: string | null; // kind "loan"
  amount: number; // cents
  dayOfMonth: number;
  memo: string;
  status: AutoTransferStatus;
  nextRunOn: string | null; // YYYY-MM-DD, only while active
  /** who or what gets the money, for the screen: a name, or the bank and number of the loan account */
  targetName: string;
}

export interface AutoTransferRun {
  id: string;
  autoTransferId: string;
  dueOn: string; // YYYY-MM-DD, the day it was meant for
  amount: number; // cents
  status: "completed" | "failed";
  reason: string | null; // why it failed (the server's message)
  transactionId: string | null;
  createdAt: Date;
}
