// @vitest-environment node
import { describe, expect, it, beforeEach, afterAll } from "vitest";
import { validationResult } from "express-validator";
import prisma from "../prisma";
import { createUser, getUserById } from "../user-db";
import {
  cancelAutoTransfer,
  createAutoTransfer,
  getAutoTransferRuns,
  getAutoTransfersByUserId,
  runDueAutoTransfers,
} from "../auto-transfer-service";
import { repayLoan, takeLoan } from "../loan-service";
import { isAutoTransferValidator } from "../validators";
import { fundUser } from "./db-setup/accounts";
import { resetDatabase } from "./db-setup/reset";

const TODAY = "2027-01-10";

const makeUser = (username: string) =>
  createUser({ firstName: "F", lastName: "L", username, password: "s3cret" });

describe("automatic transfers (PostgreSQL)", () => {
  beforeEach(async () => {
    await resetDatabase(prisma);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  const balanceOf = async (id: string) =>
    (await prisma.bankAccount.findUniqueOrThrow({ where: { id } })).balance;

  // $100 to a friend on the 31st of every month, from an account that holds $250
  const setup = async () => {
    const me = await makeUser("me");
    const friend = await makeUser("friend");
    const mine = await fundUser(me.id, 25000);
    const theirs = await fundUser(friend.id);
    const input = {
      kind: "transfer" as const,
      fromAccountId: mine,
      receiverId: friend.id,
      toAccountId: theirs,
      amount: 100,
      dayOfMonth: 31,
      memo: "용돈",
    };
    return { me, friend, mine, theirs, input };
  };

  it("runs on its day and not before, once, and the last day stands in for a missing 31st", async () => {
    const { me, friend, mine, theirs, input } = await setup();
    const auto = await createAutoTransfer(me.id, input, TODAY);
    expect(auto).toMatchObject({ status: "active", nextRunOn: "2027-01-31", amount: 10000 });
    expect(auto.targetName).toBe("L F · Test Bank ····6789");

    expect(await runDueAutoTransfers("2027-01-30")).toEqual([]);
    const [run] = await runDueAutoTransfers("2027-01-31");
    expect(run).toMatchObject({ dueOn: "2027-01-31", status: "completed", amount: 10000 });
    expect(await runDueAutoTransfers("2027-01-31")).toEqual([]);

    expect(await balanceOf(mine)).toBe(15000);
    expect(await balanceOf(theirs)).toBe(10000);
    expect((await getUserById(friend.id))!.balance).toBe(10000);
    expect(
      await prisma.transaction.findUnique({ where: { id: run.transactionId! } })
    ).toMatchObject({ senderId: me.id, receiverId: friend.id, description: "용돈" });
    expect(await prisma.notification.count({ where: { userId: friend.id } })).toBe(1);

    expect((await getAutoTransfersByUserId(me.id))[0].nextRunOn).toBe("2027-02-28");
  });

  it("a server that was off for months catches up with one run", async () => {
    const { me, mine, input } = await setup();
    const auto = await createAutoTransfer(me.id, input, TODAY);

    expect(await runDueAutoTransfers("2027-05-10")).toHaveLength(1);
    expect(await balanceOf(mine)).toBe(15000);
    expect((await getAutoTransferRuns(me.id, auto.id))[0].dueOn).toBe("2027-01-31");
    expect((await getAutoTransfersByUserId(me.id))[0].nextRunOn).toBe("2027-05-31");
  });

  it("two servers at the same moment pay once", async () => {
    const { me, mine, input } = await setup();
    await createAutoTransfer(me.id, input, TODAY);

    const runs = await Promise.all([
      runDueAutoTransfers("2027-01-31"),
      runDueAutoTransfers("2027-01-31"),
    ]);
    expect(runs.flat()).toHaveLength(1);
    expect(await balanceOf(mine)).toBe(15000);
  });

  it("too little money: nothing moves, the failure is kept, the next month is tried again", async () => {
    const { me, mine, theirs, input } = await setup();
    const auto = await createAutoTransfer(me.id, { ...input, amount: 300 }, TODAY);

    const [failed] = await runDueAutoTransfers("2027-01-31");
    expect(failed).toMatchObject({ status: "failed", transactionId: null });
    expect(failed.reason).toMatch(/not enough balance/);
    expect(await balanceOf(mine)).toBe(25000);
    expect(await prisma.transaction.count()).toBe(0);

    await prisma.bankAccount.update({ where: { id: mine }, data: { balance: 30000 } });
    expect(await runDueAutoTransfers("2027-02-28")).toHaveLength(1);
    expect(await balanceOf(theirs)).toBe(30000);
    expect((await getAutoTransferRuns(me.id, auto.id)).map((r) => r.status)).toEqual([
      "completed",
      "failed",
    ]);
  });

  it("one that fails does not stop the others, and only the asked member's are run", async () => {
    const { me, friend, mine, theirs, input } = await setup();
    await createAutoTransfer(me.id, { ...input, amount: 9999 }, TODAY);
    await createAutoTransfer(me.id, input, TODAY);
    await prisma.bankAccount.update({ where: { id: theirs }, data: { balance: 5000 } });
    const back = { ...input, fromAccountId: theirs, receiverId: me.id, toAccountId: mine };
    await createAutoTransfer(friend.id, { ...back, amount: 1 }, TODAY);

    const runs = await runDueAutoTransfers("2027-01-31", me.id);
    expect(runs.map((r) => r.status)).toEqual(["failed", "completed"]);
    expect(await runDueAutoTransfers("2027-01-31")).toHaveLength(1);
  });

  it("canceled: it never runs again; only the owner can cancel it or read its runs", async () => {
    const { me, friend, input } = await setup();
    const auto = await createAutoTransfer(me.id, input, TODAY);

    await expect(cancelAutoTransfer(friend.id, auto.id)).rejects.toMatchObject({ status: 404 });
    await expect(getAutoTransferRuns(friend.id, auto.id)).rejects.toMatchObject({ status: 404 });
    expect(await getAutoTransfersByUserId(friend.id)).toEqual([]);
    await cancelAutoTransfer(me.id, auto.id);
    await expect(cancelAutoTransfer(me.id, auto.id)).rejects.toMatchObject({ status: 404 });
    expect(await runDueAutoTransfers("2027-01-31")).toEqual([]);
    expect((await getAutoTransfersByUserId(me.id))[0]).toMatchObject({
      status: "canceled",
      nextRunOn: null,
    });
  });

  describe("loan", () => {
    // $1000 for 12 months at 5.9%: $1059 to repay
    const withLoan = async () => {
      const { me, friend, mine, input } = await setup();
      const loan = await takeLoan(me.id, {
        product: "credit",
        bankName: "신환은행",
        termMonths: 12,
        bankAccountId: mine,
        amount: 1000,
      });
      const auto = await createAutoTransfer(
        me.id,
        { kind: "loan", fromAccountId: mine, loanId: loan.id, amount: 500, dayOfMonth: 15 },
        TODAY
      );
      return { me, friend, mine, input, loan, auto };
    };

    it("repays every month, the last run pays only what is left and finishes it", async () => {
      const { me, mine, loan, auto } = await withLoan();
      expect(auto.targetName).toBe(`신환은행 ${loan.accountNumber}`);

      const amounts = [];
      for (const day of ["2027-01-15", "2027-02-15", "2027-03-15", "2027-04-15"]) {
        amounts.push((await runDueAutoTransfers(day)).map((r) => r.amount));
      }
      expect(amounts).toEqual([[50000], [50000], [5900], []]);
      expect(await balanceOf(mine)).toBe(25000 - 5900);
      expect(await prisma.loanRepayment.count({ where: { loanId: loan.id } })).toBe(3);
      expect((await getAutoTransfersByUserId(me.id))[0]).toMatchObject({
        status: "finished",
        nextRunOn: null,
      });
    });

    it("finishes when the member repays the loan by hand", async () => {
      const { me, mine, loan } = await withLoan();
      await repayLoan(me.id, loan.id, { bankAccountId: mine, amount: 1059 });

      expect((await getAutoTransfersByUserId(me.id))[0].status).toBe("finished");
      expect(await runDueAutoTransfers("2027-01-15")).toEqual([]);
      await expect(
        createAutoTransfer(me.id, {
          kind: "loan",
          fromAccountId: mine,
          loanId: loan.id,
          amount: 1,
          dayOfMonth: 1,
        })
      ).rejects.toMatchObject({ status: 400 });
    });

    it("someone else's loan is not found", async () => {
      const { friend, input, loan } = await withLoan();
      await expect(
        createAutoTransfer(friend.id, {
          kind: "loan",
          fromAccountId: input.toAccountId,
          loanId: loan.id,
          amount: 1,
          dayOfMonth: 1,
        })
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  it("refuses wrong amounts, days and accounts, and saves nothing", async () => {
    const { me, friend, mine, theirs, input } = await setup();
    for (const [wrong, status] of [
      [{ amount: 0 }, 400],
      [{ amount: 1.5 }, 400],
      [{ dayOfMonth: 0 }, 400],
      [{ dayOfMonth: 32 }, 400],
      [{ kind: "x" }, 400],
      [{ fromAccountId: theirs }, 403],
      [{ toAccountId: mine }, 403],
      [{ receiverId: me.id, toAccountId: mine }, 400],
      [{ receiverId: undefined }, 400],
    ] as const) {
      await expect(
        createAutoTransfer(me.id, { ...input, ...(wrong as object) }, TODAY),
        JSON.stringify(wrong)
      ).rejects.toMatchObject({ status });
    }
    expect(await prisma.autoTransfer.count()).toBe(0);
    expect(friend.id).not.toBe(me.id);
  });

  it("the server entrance refuses wrong fields, and asks for the target of the kind", async () => {
    const rejected = async (body: object) => {
      const req: any = { body };
      for (const rule of isAutoTransferValidator) await rule.run(req);
      return validationResult(req)
        .array()
        .map((e: any) => e.param);
    };
    const base = { fromAccountId: "abcdefg", amount: 1, dayOfMonth: 1 };
    expect(await rejected({ ...base, kind: "loan", loanId: "abcdefg" })).toEqual([]);
    expect(await rejected({ ...base, kind: "loan" })).toEqual(["loanId"]);
    expect(await rejected({ ...base, kind: "transfer" })).toEqual(["receiverId", "toAccountId"]);
    expect(
      await rejected({ kind: "x", fromAccountId: "?", amount: 0, dayOfMonth: 32, memo: 1 })
    ).toEqual(["kind", "fromAccountId", "amount", "dayOfMonth", "memo"]);
  });
});
