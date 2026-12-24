// @vitest-environment node
import { describe, expect, it, beforeEach, afterAll } from "vitest";
import { validationResult } from "express-validator";
import { LOAN_BANKS, LOAN_PRODUCT_IDS, LOAN_PRODUCTS, MAX_BALANCE_CENTS } from "@rwa/shared";
import prisma from "../prisma";
import { createUser, getUserById } from "../user-db";
import { getLoansByUserId, repayLoan, takeLoan } from "../loan-service";
import { isLoanValidator } from "../validators";
import { fundUser } from "./db-setup/accounts";
import { resetDatabase } from "./db-setup/reset";

const BANK = LOAN_BANKS[1];

const makeUser = (username: string) =>
  createUser({ firstName: "F", lastName: "L", username, password: "s3cret" });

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

  it.each(LOAN_PRODUCT_IDS)("%s: $1 and the maximum are paid into the account", async (product) => {
    const { maxDollars, annualRateBp } = LOAN_PRODUCTS[product];
    const user = await makeUser("me");
    const accountId = await fundUser(user.id, 1000);

    await takeLoan(user.id, { product, bankName: BANK, bankAccountId: accountId, amount: 1 });
    const loan = await takeLoan(user.id, {
      product,
      bankName: BANK,
      bankAccountId: accountId,
      amount: maxDollars,
    });

    expect(loan).toMatchObject({
      product,
      annualRateBp,
      bankName: BANK,
      amount: maxDollars * 100,
      remaining: maxDollars * 100,
      repaidAt: null,
    });
    expect(loan.accountNumber).toMatch(/^\d{12}$/);
    const cents = 1000 + (1 + maxDollars) * 100;
    expect(await balanceOf(accountId)).toBe(cents);
    expect((await getUserById(user.id))!.balance).toBe(cents);
    expect(
      await prisma.bankTransfer.findUnique({ where: { id: loan.bankTransferId } })
    ).toMatchObject({ type: "deposit", status: "completed", amount: loan.amount });
  });

  it("refuses an amount outside the product's range, an unknown product and an unknown bank (400)", async () => {
    const user = await makeUser("me");
    const accountId = await fundUser(user.id);

    for (const product of LOAN_PRODUCT_IDS) {
      for (const amount of [-1, 0, 1.5, LOAN_PRODUCTS[product].maxDollars + 1, "5" as any]) {
        await expect(
          takeLoan(user.id, { product, bankName: BANK, bankAccountId: accountId, amount }),
          `${product} ${amount}`
        ).rejects.toMatchObject({ status: 400 });
      }
    }
    await expect(
      takeLoan(user.id, {
        product: "toString" as any,
        bankName: BANK,
        bankAccountId: accountId,
        amount: 1,
      })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      takeLoan(user.id, { product: "credit", bankName: "x", bankAccountId: accountId, amount: 1 })
    ).rejects.toMatchObject({ status: 400 });
    await expectNothingSaved();
  });

  it("refuses someone else's account (403), a deleted one and a full one (400)", async () => {
    const me = await makeUser("me");
    const other = await makeUser("other");
    const mine = await fundUser(me.id);
    const theirs = await fundUser(other.id);
    const take = (bankAccountId: string) =>
      takeLoan(me.id, { product: "credit", bankName: BANK, bankAccountId, amount: 10 });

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
    await takeLoan(me.id, { product: "credit", bankName: BANK, bankAccountId: mine, amount: 1 });
    await takeLoan(me.id, { product: "sunshine", bankName: BANK, bankAccountId: mine, amount: 2 });

    expect((await getLoansByUserId(me.id)).map((l) => l.product)).toEqual(["sunshine", "credit"]);
    expect(await getLoansByUserId(other.id)).toEqual([]);
  });

  describe("repayment", () => {
    const setup = async () => {
      const me = await makeUser("me");
      const accountId = await fundUser(me.id);
      const loan = await takeLoan(me.id, {
        product: "credit",
        bankName: BANK,
        bankAccountId: accountId,
        amount: 100,
      });
      const repay = (amount: number, bankAccountId = accountId, userId = me.id) =>
        repayLoan(userId, loan.id, { bankAccountId, amount });
      return { me, accountId, loan, repay };
    };
    const remainingOf = async (id: string) =>
      (await prisma.loan.findUniqueOrThrow({ where: { id } })).remaining;

    it("in parts: the debt and the account go down together, and the last one closes the loan", async () => {
      const { me, accountId, repay } = await setup();

      expect(await repay(1)).toMatchObject({ remaining: 9900, repaidAt: null });
      expect(await balanceOf(accountId)).toBe(9900);
      const closed = await repay(99);
      expect(closed.remaining).toBe(0);
      expect(closed.repaidAt).toBeInstanceOf(Date);
      expect(await balanceOf(accountId)).toBe(0);
      expect((await getUserById(me.id))!.balance).toBe(0);
      await expect(repay(1)).rejects.toMatchObject({
        status: 400,
        message: expect.stringMatching(/already repaid/),
      });
    });

    it("refuses a wrong amount, too little money, and other people's loans and accounts", async () => {
      const { me, accountId, loan, repay } = await setup();
      const other = await makeUser("other");
      const theirs = await fundUser(other.id, 100000);

      for (const amount of [-1, 0, 1.5, 101, "5" as any]) {
        await expect(repay(amount), String(amount)).rejects.toMatchObject({ status: 400 });
      }
      await expect(repay(1, theirs)).rejects.toMatchObject({ status: 403 });
      await expect(repay(1, theirs, other.id)).rejects.toMatchObject({ status: 404 });
      await prisma.bankAccount.update({ where: { id: accountId }, data: { balance: 99 } });
      await expect(repay(1)).rejects.toMatchObject({
        status: 400,
        message: expect.stringMatching(/not enough/),
      });

      expect(await remainingOf(loan.id)).toBe(10000);
      expect(await balanceOf(theirs)).toBe(100000);
      expect(await prisma.bankTransfer.count({ where: { userId: me.id } })).toBe(1); // the payout
    });

    it("two full repayments at the same moment: only one is paid", async () => {
      const { accountId, loan, repay } = await setup();
      await prisma.bankAccount.update({ where: { id: accountId }, data: { balance: 50000 } });

      const results = await Promise.allSettled([repay(100), repay(100)]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await remainingOf(loan.id)).toBe(0);
      expect(await balanceOf(accountId)).toBe(40000);
    });
  });

  it("the server entrance refuses wrong fields", async () => {
    const req: any = { body: { product: "car", bankName: "x", bankAccountId: "?", amount: 1.5 } };
    for (const rule of isLoanValidator) await rule.run(req);
    const fields = validationResult(req)
      .array()
      .map((e: any) => e.param);
    expect(fields).toEqual(["product", "bankName", "bankAccountId", "amount"]);
  });
});
