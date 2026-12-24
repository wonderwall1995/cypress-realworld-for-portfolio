/**
 * Automatic transfers: on a day of every month, money goes to another member or repays a loan.
 *
 * One run is ONE database transaction: the money moves, the run is written down and the next day is set.
 * A refused run (for example: not enough balance) moves nothing, is written down as failed, and waits for the
 * next month. The server looks for due ones every minute (app.ts). After a pause it catches up with one run,
 * not with one for every month it missed.
 */
import shortid from "shortid";
import type { AutoTransfer as AutoTransferRow, AutoTransferRun as RunRow } from "@prisma/client";
import prisma, { DbClient } from "./prisma";
import { HttpError } from "./http-error";
import { loadUsableAccount, lockUsers } from "./account-money";
import { createTransactionInTransaction } from "./transaction-db";
import { repayLoanInTransaction } from "./loan-service";
import { publishNotifications } from "./notification-stream";
import {
  AutoTransfer,
  AutoTransferKind,
  AutoTransferRun,
  isValidAmountDollars,
  nextRunOn,
  NotificationType,
  todayInKorea,
} from "@rwa/shared";

const toDay = (date: Date) => date.toISOString().slice(0, 10);
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

const toRun = (row: RunRow): AutoTransferRun => ({ ...row, dueOn: toDay(row.dueOn) });

export interface CreateAutoTransferInput {
  kind: AutoTransferKind;
  fromAccountId: string;
  amount: number; // whole dollars, like transfers
  dayOfMonth: number;
  memo?: string;
  receiverId?: string; // kind "transfer"
  toAccountId?: string; // kind "transfer"
  loanId?: string; // kind "loan"
}

export const createAutoTransfer = async (
  userId: string,
  input: CreateAutoTransferInput,
  today = todayInKorea()
): Promise<AutoTransfer> => {
  const { kind, amount, dayOfMonth } = input;
  if (kind !== "transfer" && kind !== "loan") {
    throw new HttpError(400, "kind must be transfer or loan");
  }
  if (!isValidAmountDollars(amount)) {
    throw new HttpError(400, "amount must be a whole number of dollars, 1 or more");
  }
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    throw new HttpError(400, "dayOfMonth must be from 1 to 31");
  }

  const row = await prisma.$transaction(async (tx) => {
    await lockUsers(tx, [userId]); // the loan cannot be repaid between the check and the insert
    await loadUsableAccount(tx, input.fromAccountId, userId, "my");
    let target;
    if (kind === "transfer") {
      const { receiverId, toAccountId } = input;
      if (!receiverId) throw new HttpError(400, "choose a receiver");
      await loadUsableAccount(tx, toAccountId, receiverId, "the receiver's");
      if (toAccountId === input.fromAccountId) {
        throw new HttpError(400, "choose two different bank accounts");
      }
      target = { receiverId, toAccountId };
    } else {
      // someone else's loan looks the same as one that does not exist
      const loan = await tx.loan.findFirst({ where: { id: input.loanId ?? "", userId } });
      if (!loan) throw new HttpError(404, "loan not found");
      if (loan.remaining === 0) throw new HttpError(400, "this loan is already repaid");
      target = { loanId: loan.id };
    }
    const now = new Date();
    return tx.autoTransfer.create({
      data: {
        id: shortid(),
        userId,
        kind,
        fromAccountId: input.fromAccountId,
        ...target,
        amount: amount * 100,
        dayOfMonth,
        memo: input.memo?.trim() || "자동이체",
        nextRunOn: toDate(nextRunOn(dayOfMonth, today)),
        createdAt: now,
        modifiedAt: now,
      },
    });
  });
  return (await withTargetNames([row]))[0];
};

/** Adds what the screen shows as the target. Of a receiver's account only the bank and the last 4 digits. */
const withTargetNames = async (rows: AutoTransferRow[]): Promise<AutoTransfer[]> => {
  const idsOf = (key: "receiverId" | "toAccountId" | "loanId") =>
    rows.flatMap((row) => row[key] ?? []);
  const [users, accounts, loans] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: idsOf("receiverId") } } }),
    prisma.bankAccount.findMany({ where: { id: { in: idsOf("toAccountId") } } }),
    prisma.loan.findMany({ where: { id: { in: idsOf("loanId") } } }),
  ]);
  return rows.map(({ userId: _userId, createdAt: _c, modifiedAt: _m, ...row }) => {
    const user = users.find(({ id }) => id === row.receiverId);
    const account = accounts.find(({ id }) => id === row.toAccountId);
    const loan = loans.find(({ id }) => id === row.loanId);
    const targetName = loan
      ? `${loan.bankName} ${loan.accountNumber}`
      : [
          user && `${user.lastName} ${user.firstName}`,
          account && `${account.bankName} ····${account.accountNumber.slice(-4)}`,
        ]
          .filter(Boolean)
          .join(" · ");
    return { ...row, nextRunOn: row.nextRunOn && toDay(row.nextRunOn), targetName };
  });
};

export const getAutoTransfersByUserId = async (userId: string): Promise<AutoTransfer[]> =>
  withTargetNames(
    await prisma.autoTransfer.findMany({ where: { userId }, orderBy: { createdAt: "desc" } })
  );

/** The runs of one of my automatic transfers, the newest day first. */
export const getAutoTransferRuns = async (
  userId: string,
  autoTransferId: string
): Promise<AutoTransferRun[]> => {
  const found = await prisma.autoTransfer.findFirst({ where: { id: autoTransferId, userId } });
  if (!found) throw new HttpError(404, "auto transfer not found");
  const runs = await prisma.autoTransferRun.findMany({
    where: { autoTransferId },
    orderBy: { dueOn: "desc" },
  });
  return runs.map(toRun);
};

/** Stops an active automatic transfer. Its runs stay. */
export const cancelAutoTransfer = async (userId: string, autoTransferId: string): Promise<void> => {
  const { count } = await prisma.autoTransfer.updateMany({
    where: { id: autoTransferId, userId, status: "active" },
    data: { status: "canceled", nextRunOn: null, modifiedAt: new Date() },
  });
  if (count === 0) throw new HttpError(404, "auto transfer not found");
};

// ---------------------------------------------------------------- running

/** Moves the money of one run. Throws an HttpError when it is refused. */
const pay = async (tx: DbClient, auto: AutoTransferRow) => {
  if (auto.kind === "loan") {
    const loan = await tx.loan.findUniqueOrThrow({ where: { id: auto.loanId! } });
    const amount = Math.min(auto.amount, loan.remaining); // the last run pays only what is left
    await repayLoanInTransaction(tx, auto.userId, loan.id, {
      bankAccountId: auto.fromAccountId,
      amount: amount / 100,
    });
    return { amount, transactionId: null, notifications: [] as NotificationType[] };
  }
  const { transaction, notifications } = await createTransactionInTransaction(tx, auto.userId, {
    receiverId: auto.receiverId!,
    myAccountId: auto.fromAccountId,
    otherAccountId: auto.toAccountId!,
    amount: auto.amount / 100,
    description: auto.memo,
  });
  return { amount: auto.amount, transactionId: transaction.id, notifications };
};

const runOne = async (id: string, today: string): Promise<AutoTransferRun | undefined> => {
  let notifications: NotificationType[] = [];

  // `refusal`: the first try was refused and undone, this time only write that down
  const attempt = (refusal?: HttpError) =>
    prisma.$transaction(async (tx) => {
      // The members first, then this row: the same order as everywhere else, so nothing waits for each other.
      const { userId, receiverId } = await tx.autoTransfer.findUniqueOrThrow({ where: { id } });
      await lockUsers(tx, receiverId ? [userId, receiverId] : [userId]);
      await tx.$queryRaw`SELECT "id" FROM "auto_transfers" WHERE "id" = ${id} FOR UPDATE`;
      // read again behind the locks: another server or request may have run or canceled it meanwhile
      const auto = await tx.autoTransfer.findUniqueOrThrow({ where: { id } });
      if (auto.status !== "active" || !auto.nextRunOn || toDay(auto.nextRunOn) > today) return;

      const paid = refusal ? undefined : await pay(tx, auto);
      notifications = paid?.notifications ?? [];

      const now = new Date();
      // a loan that was just repaid has finished it already: then there is no next day
      await tx.autoTransfer.updateMany({
        where: { id, status: "active" },
        data: { nextRunOn: toDate(nextRunOn(auto.dayOfMonth, today)), modifiedAt: now },
      });
      return tx.autoTransferRun.create({
        data: {
          id: shortid(),
          autoTransferId: id,
          dueOn: auto.nextRunOn,
          amount: paid?.amount ?? auto.amount,
          status: refusal ? "failed" : "completed",
          reason: refusal?.message,
          transactionId: paid?.transactionId,
          createdAt: now,
        },
      });
    });

  let run;
  try {
    run = await attempt();
  } catch (error) {
    if (!(error instanceof HttpError)) throw error; // ours (for example the database): try again in a minute
    run = await attempt(error);
  }
  await publishNotifications(notifications); // only after the commit
  return run && toRun(run);
};

/** Runs everything that is due on `today` (or was due before it), of one member or of everybody. */
export const runDueAutoTransfers = async (
  today = todayInKorea(),
  userId?: string
): Promise<AutoTransferRun[]> => {
  const due = await prisma.autoTransfer.findMany({
    where: { status: "active", nextRunOn: { lte: toDate(today) }, userId },
    orderBy: [{ nextRunOn: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const runs: AutoTransferRun[] = [];
  for (const { id } of due) {
    try {
      const run = await runOne(id, today);
      if (run) runs.push(run);
    } catch (error) {
      console.error(`auto transfer ${id} could not run`, error); // the others still run
    }
  }
  return runs;
};
