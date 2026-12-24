// @vitest-environment node
import { describe, expect, it, beforeEach, afterAll } from "vitest";
import { validationResult } from "express-validator";
import { loanInterestCents, MAX_BALANCE_CENTS } from "@rwa/shared";
import prisma from "../prisma";
import { createUser, getUserById } from "../user-db";
import {
  getLoanOptions,
  getLoanRepayments,
  getLoansByUserId,
  repayLoan,
  takeLoan,
} from "../loan-service";
import { isLoanValidator } from "../validators";
import { fundUser } from "./db-setup/accounts";
import { resetDatabase } from "./db-setup/reset";

const makeUser = (username: string) =>
  createUser({ firstName: "F", lastName: "L", username, password: "s3cret" });

// a loan that is fine; every test changes what it is about
const LOAN = { product: "credit", bankName: "신환은행", termMonths: 12 };

describe("loans (PostgreSQL)", () => {
  beforeEach(async () => {
    await resetDatabase(prisma);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  const balanceOf = async (id: string) =>
    (await prisma.bankAccount.findUniqueOrThrow({ where: { id } })).balance;

  // a refused loan leaves no loan, no transfer and no feed entry
  const expectNothingSaved = async () => {
    expect(await prisma.loan.count()).toBe(0);
    expect(await prisma.bankTransfer.count()).toBe(0);
    expect(await prisma.transaction.count()).toBe(0);
  };

  it("interest: principal x rate x years, rounded up to whole dollars", () => {
    expect(loanInterestCents(1000, 590, 12)).toBe(5900);
    expect(loanInterestCents(1000, 590, 24)).toBe(11800);
    expect(loanInterestCents(500, 890, 36)).toBe(13400); // 133.5
    expect(loanInterestCents(1, 380, 12)).toBe(100); // 0.038
    expect(loanInterestCents(500_000, 380, 36)).toBe(5_700_000);
  });

  it("the products and banks come from the database and survive a reset", async () => {
    const { products, banks } = await getLoanOptions();
    expect(products.map((p) => [p.id, p.maxDollars, p.annualRateBp])).toEqual([
      ["mortgage", 500_000, 380],
      ["credit", 50_000, 590],
      ["sunshine", 15_000, 890],
    ]);
    expect(banks).toHaveLength(5);
  });

  it("every product: $1 and the maximum are paid into the account, and the interest is owed too", async () => {
    const user = await makeUser("me");
    const accountId = await fundUser(user.id, 1000);
    let cents = 1000;

    for (const { id: product, maxDollars, annualRateBp } of (await getLoanOptions()).products) {
      for (const amount of [1, maxDollars]) {
        const loan = await takeLoan(user.id, {
          ...LOAN,
          product,
          termMonths: 36,
          bankAccountId: accountId,
          amount,
        });
        cents += amount * 100;
        const interest = loanInterestCents(amount, annualRateBp, 36);
        expect(loan).toMatchObject({
          product,
          annualRateBp,
          bankName: LOAN.bankName,
          termMonths: 36,
          amount: amount * 100,
          interest,
          remaining: amount * 100 + interest,
          repaidAt: null,
        });
        expect(loan.accountNumber).toMatch(/^\d{12}$/);
        expect(
          await prisma.bankTransfer.findUnique({ where: { id: loan.bankTransferId } })
        ).toMatchObject({ type: "deposit", status: "completed", amount: loan.amount });
      }
    }
    expect(await balanceOf(accountId)).toBe(cents);
    expect((await getUserById(user.id))!.balance).toBe(cents);
  });

  it("refuses an amount out of range, and an unknown product, bank or term (400)", async () => {
    const user = await makeUser("me");
    const accountId = await fundUser(user.id);

    for (const wrong of [
      { amount: -1 },
      { amount: 0 },
      { amount: 1.5 },
      { amount: 50_001 },
      { amount: "5" as any },
      { product: "car" },
      { bankName: "x" },
      { termMonths: 13 },
    ]) {
      await expect(
        takeLoan(user.id, { ...LOAN, bankAccountId: accountId, amount: 1, ...wrong }),
        JSON.stringify(wrong)
      ).rejects.toMatchObject({ status: 400 });
    }
    await expectNothingSaved();
  });

  it("refuses someone else's account (403), a deleted one and a full one (400)", async () => {
    const me = await makeUser("me");
    const other = await makeUser("other");
    const mine = await fundUser(me.id);
    const theirs = await fundUser(other.id);
    const take = (bankAccountId: string) => takeLoan(me.id, { ...LOAN, bankAccountId, amount: 10 });

    await expect(take(theirs)).rejects.toMatchObject({ status: 403 });
    await prisma.bankAccount.update({ where: { id: mine }, data: { visible: false } });
    await expect(take(mine)).rejects.toMatchObject({ status: 400 });
    await prisma.bankAccount.update({
      where: { id: mine },
      data: { visible: true, balance: MAX_BALANCE_CENTS },
    });
    await expect(take(mine)).rejects.toMatchObject({ status: 400 });
    await expectNothingSaved();
  });

  it("lists only my loans, the newest first", async () => {
    const me = await makeUser("me");
    const other = await makeUser("other");
    const mine = await fundUser(me.id);
    await takeLoan(me.id, { ...LOAN, bankAccountId: mine, amount: 1 });
    await takeLoan(me.id, { ...LOAN, product: "sunshine", bankAccountId: mine, amount: 2 });

    expect((await getLoansByUserId(me.id)).map((l) => l.product)).toEqual(["sunshine", "credit"]);
    expect(await getLoansByUserId(other.id)).toEqual([]);
  });

  describe("repayment", () => {
    // $1000 for 12 months at 5.9%: $59 interest
    const setup = async () => {
      const me = await makeUser("me");
      const accountId = await fundUser(me.id, 5900);
      const loan = await takeLoan(me.id, { ...LOAN, bankAccountId: accountId, amount: 1000 });
      const repay = (amount: number, bankAccountId = accountId, userId = me.id) =>
        repayLoan(userId, loan.id, { bankAccountId, amount });
      return { me, accountId, loan, repay };
    };
    const remainingOf = async (id: string) =>
      (await prisma.loan.findUniqueOrThrow({ where: { id } })).remaining;

    it("in parts: interest first, then principal; every part is kept, and the last one closes the loan", async () => {
      const { me, accountId, loan, repay } = await setup();

      expect(await repay(30)).toMatchObject({ remaining: 102900, repaidAt: null });
      await repay(40);
      const closed = await repay(989);
      expect(closed.remaining).toBe(0);
      expect(closed.repaidAt).toBeInstanceOf(Date);
      expect(await balanceOf(accountId)).toBe(0);
      expect((await getUserById(me.id))!.balance).toBe(0);
      await expect(repay(1)).rejects.toMatchObject({
        status: 400,
        message: expect.stringMatching(/already repaid/),
      });

      const history = await getLoanRepayments(me.id, loan.id);
      expect(
        history.map((r) => [r.amount, r.interest, r.principal, r.remainingAfter]).reverse()
      ).toEqual([
        [3000, 3000, 0, 102900],
        [4000, 2900, 1100, 98900],
        [98900, 0, 98900, 0],
      ]);
      for (const { bankTransferId, amount } of history) {
        expect(
          await prisma.bankTransfer.findUnique({ where: { id: bankTransferId } })
        ).toMatchObject({ type: "withdrawal", status: "completed", amount, source: accountId });
      }
    });

    it("refuses a wrong amount, too little money, and other people's loans and accounts", async () => {
      const { me, accountId, loan, repay } = await setup();
      const other = await makeUser("other");
      const theirs = await fundUser(other.id, 100000);

      for (const amount of [-1, 0, 1.5, 1060, "5" as any]) {
        await expect(repay(amount), String(amount)).rejects.toMatchObject({ status: 400 });
      }
      await expect(repay(1, theirs)).rejects.toMatchObject({ status: 403 });
      await expect(repay(1, theirs, other.id)).rejects.toMatchObject({ status: 404 });
      await expect(getLoanRepayments(other.id, loan.id)).rejects.toMatchObject({ status: 404 });
      await prisma.bankAccount.update({ where: { id: accountId }, data: { balance: 99 } });
      await expect(repay(1)).rejects.toMatchObject({
        status: 400,
        message: expect.stringMatching(/not enough/),
      });

      expect(await remainingOf(loan.id)).toBe(105900);
      expect(await balanceOf(theirs)).toBe(100000);
      expect(await getLoanRepayments(me.id, loan.id)).toEqual([]);
      expect(await prisma.bankTransfer.count({ where: { userId: me.id } })).toBe(1); // the payout
    });

    it("two full repayments at the same moment: only one is paid", async () => {
      const { me, accountId, loan, repay } = await setup();
      await prisma.bankAccount.update({ where: { id: accountId }, data: { balance: 300000 } });

      const results = await Promise.allSettled([repay(1059), repay(1059)]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await remainingOf(loan.id)).toBe(0);
      expect(await balanceOf(accountId)).toBe(300000 - 105900);
      expect(await getLoanRepayments(me.id, loan.id)).toHaveLength(1);
    });
  });

  it("the server entrance refuses wrong fields", async () => {
    const req: any = {
      body: { product: "", bankName: 1, termMonths: 13, bankAccountId: "?", amount: 1.5 },
    };
    for (const rule of isLoanValidator) await rule.run(req);
    const fields = validationResult(req)
      .array()
      .map((e: any) => e.param);
    expect(fields).toEqual(["product", "bankName", "termMonths", "bankAccountId", "amount"]);
  });
});
