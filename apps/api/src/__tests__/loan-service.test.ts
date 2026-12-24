// @vitest-environment node
import { describe, expect, it, beforeEach, afterAll } from "vitest";
import { validationResult } from "express-validator";
import { LOAN_PRODUCT_IDS, LOAN_PRODUCTS, MAX_BALANCE_CENTS } from "@rwa/shared";
import prisma from "../prisma";
import { createUser, getUserById } from "../user-db";
import { getLoansByUserId, takeLoan } from "../loan-service";
import { isLoanValidator } from "../validators";
import { fundUser } from "./db-setup/accounts";
import { resetDatabase } from "./db-setup/reset";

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

    await takeLoan(user.id, { product, bankAccountId: accountId, amount: 1 });
    const loan = await takeLoan(user.id, { product, bankAccountId: accountId, amount: maxDollars });

    expect(loan).toMatchObject({ product, annualRateBp, amount: maxDollars * 100 });
    const cents = 1000 + (1 + maxDollars) * 100;
    expect(await balanceOf(accountId)).toBe(cents);
    expect((await getUserById(user.id))!.balance).toBe(cents);
    expect(
      await prisma.bankTransfer.findUnique({ where: { id: loan.bankTransferId } })
    ).toMatchObject({ type: "deposit", status: "completed", amount: loan.amount });
  });

  it("refuses an amount outside the product's range and an unknown product (400)", async () => {
    const user = await makeUser("me");
    const accountId = await fundUser(user.id);

    for (const product of LOAN_PRODUCT_IDS) {
      for (const amount of [-1, 0, 1.5, LOAN_PRODUCTS[product].maxDollars + 1, "5" as any]) {
        await expect(
          takeLoan(user.id, { product, bankAccountId: accountId, amount }),
          `${product} ${amount}`
        ).rejects.toMatchObject({ status: 400 });
      }
    }
    await expect(
      takeLoan(user.id, { product: "toString" as any, bankAccountId: accountId, amount: 1 })
    ).rejects.toMatchObject({ status: 400 });
    await expectNothingSaved();
  });

  it("refuses someone else's account (403), a deleted one and a full one (400)", async () => {
    const me = await makeUser("me");
    const other = await makeUser("other");
    const mine = await fundUser(me.id);
    const theirs = await fundUser(other.id);
    const take = (bankAccountId: string) =>
      takeLoan(me.id, { product: "credit", bankAccountId, amount: 10 });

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
    await takeLoan(me.id, { product: "credit", bankAccountId: mine, amount: 1 });
    await takeLoan(me.id, { product: "sunshine", bankAccountId: mine, amount: 2 });

    expect((await getLoansByUserId(me.id)).map((l) => l.product)).toEqual(["sunshine", "credit"]);
    expect(await getLoansByUserId(other.id)).toEqual([]);
  });

  it("the server entrance refuses wrong fields", async () => {
    const req: any = { body: { product: "car", bankAccountId: "?", amount: 1.5 } };
    for (const rule of isLoanValidator) await rule.run(req);
    const fields = validationResult(req)
      .array()
      .map((e: any) => e.param);
    expect(fields).toEqual(["product", "bankAccountId", "amount"]);
  });
});
