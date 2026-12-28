import { User } from "./user";
import { BankAccount } from "./bankaccount";
import { Transaction } from "./transaction";
import { Like } from "./like";
import { BankTransfer } from "./banktransfer";
import { Loan } from "./loan";
import { NotificationType } from "./notification";
import { Comment } from "./comment";

export interface DbSchema {
  users: User[];
  bankaccounts: BankAccount[];
  transactions: Transaction[];
  likes: Like[];
  comments: Comment[];
  notifications: NotificationType[];
  banktransfers: BankTransfer[];
  loans: Loan[];
}
