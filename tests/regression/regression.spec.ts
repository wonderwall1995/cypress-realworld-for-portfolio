import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { FundedUser } from "../e2e/api/create-funded-user";
import { createUsersWithApi } from "../e2e/api/create-users";
import { expectLoggedInAsWithApi } from "../e2e/api/expect-logged-in-as";
import { expectProfileBalanceIsAccountSumWithApi } from "../e2e/api/expect-profile-balance";
import { getCommentsWithApi } from "../e2e/api/get-comments";
import { getMeWithApi } from "../e2e/api/get-me";
import { getMyTransactionsWithApi } from "../e2e/api/get-my-transactions";
import { hardDeleteBankAccountsWithApi } from "../e2e/api/hard-delete-bank-accounts";
import { loginWithApi } from "../e2e/api/login";
import { transferWithApi } from "../e2e/api/transfer";
import { expectBankAccountOnScreen } from "../e2e/common/expect-bank-account-on-screen";
import { expectProfileBalanceOnScreen } from "../e2e/common/expect-profile-balance-on-screen";
import { signIn } from "../e2e/common/signin";
import { signUp } from "../e2e/common/signup";
import { openTransactionDetail, writeComment } from "../e2e/common/transaction-detail";
import { applyAmountFilter, openMyTransactions } from "../e2e/common/transaction-filter";
import { transfer } from "../e2e/common/transfer";
import { fixtureValue, runFixtures } from "../e2e/fixture/run-fixtures";
import { runUser } from "../e2e/fixture/run-user";
import { SELECTION_FILE } from "./playwright.config";
import { Slot, SLOTS } from "./select-fixtures";

// 리그레션: 고른 Fixture 한 벌로 가입부터 필터까지 한 번에 지나간다. 저장된 값을 모두 쓰는 가장 짧은 흐름이다.
// 거절과 경계값은 tests/e2e 의 000~009가 시험하므로 여기서는 하지 않는다.
// 단계는 tests/e2e 의 공통 코드와 API 도구를 그대로 쓴다. 리그레션만의 도구는 만들지 않는다.
const START_DOLLARS = 2000; // 저장된 금액을 모두 보내도 모자라지 않는다

for (const slot of Object.keys(SLOTS) as Slot[]) {
  test(SLOTS[slot], async ({ page }) => {
    const { skipped } = JSON.parse(readFileSync(SELECTION_FILE, "utf8")).slots[slot];
    test.skip(!!skipped, skipped);
    const values = runFixtures(slot)!;
    const dollarsOf = (item: string) => Number(fixtureValue(values, item));

    // 1) 가입: B, C는 API로 준비하고, A는 화면에서 이 값으로 가입한다
    const { B, C } = await createUsersWithApi(page, ["B", "C"], START_DOLLARS, slot);
    await page.context().clearCookies();
    await page.goto("/signin");
    const user = await signUp(page, runUser(slot, "A"));

    // 2) 준비 (API): A의 은행 계좌와 돈, 그리고 세 사람 사이의 이체
    await loginWithApi(page, user);
    const { id } = await getMeWithApi(page);
    const bank = {
      bankName: fixtureValue(values, "A.bankName"),
      accountNumber: fixtureValue(values, "A.accountNumber"),
    };
    const created = await page.request.post("/api/bankAccounts", { data: bank });
    expect(created.status()).toBe(200);
    const account = { ...bank, id: (await created.json()).account.id as string };
    const deposit = await page.request.post("/api/bankTransfers", {
      data: { bankAccountId: account.id, amount: START_DOLLARS, type: "deposit" },
    });
    expect(deposit.status()).toBe(201);
    const A: FundedUser = { user: { ...user, id }, account };

    const sent = [
      await transferWithApi(page, A, B, dollarsOf("sentSmallDollars")),
      await transferWithApi(page, A, C, dollarsOf("sentBigDollars")),
      await transferWithApi(page, A, B, dollarsOf("cycleDollars")),
    ];
    await loginWithApi(page, B.user);
    const got = [await transferWithApi(page, B, A, dollarsOf("gotSmallDollars"))];
    await loginWithApi(page, C.user);
    got.push(await transferWithApi(page, C, A, dollarsOf("gotBigDollars")));

    // 3) 로그인: 화면에 이 아이디가 보이고, 서버에 가입한 값이 그대로 있다
    await page.goto("/signin");
    await signIn(page, A.user);
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("sidenav-username")).toHaveText(`@${A.user.username}`);
    await expectLoggedInAsWithApi(page, A.user);
    expect(await getMeWithApi(page)).toMatchObject({
      lastName: A.user.lastName,
      firstName: A.user.firstName,
      phoneNumber: A.user.phoneNumber,
    });
    await expectBankAccountOnScreen(page, A.account, true);

    // 4) 이체 (화면): 돈이 정확히 줄고, 화면과 서버의 잔액이 같다
    const known = [...sent, ...got].map((one) => one.id);
    await transfer(
      page,
      B.user,
      { dollars: dollarsOf("dollars"), memo: "리그레션" },
      A.user.password
    );
    const cents = (items: { amount: number }[]) => items.reduce((sum, one) => sum + one.amount, 0);
    const last = (await getMyTransactionsWithApi(page)).find(
      (one) => !known.includes(one.id) && one.receiverId === B.user.id
    )!;
    expect(last.amount).toBe(dollarsOf("dollars") * 100);
    sent.push(last);
    const balance = await expectProfileBalanceIsAccountSumWithApi(page);
    expect(balance).toBe(START_DOLLARS * 100 - cents(sent) + cents(got));
    await expectProfileBalanceOnScreen(page, balance);

    // 5) 거래 상세: 댓글이 화면에 보이고 서버에도 같은 글로 있다
    const comment = fixtureValue(values, "comment");
    await openTransactionDetail(page, last.id);
    await writeComment(page, last.id, comment);
    const comments = await getCommentsWithApi(page, last.id);
    expect(comments.map(({ userId, content }) => ({ userId, content }))).toEqual([
      { userId: id, content: comment },
    ]);

    // 6) 필터: 구간 안의 거래만 화면에 보이고, 서버의 답도 같다
    await openMyTransactions(page);
    for (const [kind, items] of [
      ["withdrawal", sent],
      ["deposit", got],
    ] as const) {
      for (const [min, max] of [
        [1, 100],
        [200, 400],
      ]) {
        const inside = items
          .filter(({ amount }) => amount >= min * 100 && amount <= max * 100)
          .map((one) => one.id as string);
        await applyAmountFilter(page, kind, { min: String(min), max: String(max) });
        await expect(page.locator("[data-testid^=transaction-item-]")).toHaveCount(inside.length);
        for (const one of inside) {
          await expect(page.getByTestId(`transaction-item-${one}`)).toBeVisible();
        }
        const listed = await getMyTransactionsWithApi(page, {
          [`${kind}Min`]: min * 100,
          [`${kind}Max`]: max * 100,
        });
        expect(listed.map((one) => one.id).sort()).toEqual([...inside].sort());
      }
      await applyAmountFilter(page, kind, { min: "", max: "" });
    }

    // 정리: 세 사람의 은행 계좌를 API로 완전히 지운다 (유저와 거래 기록은 남는다)
    for (const who of [A, B, C]) {
      await loginWithApi(page, who.user);
      await hardDeleteBankAccountsWithApi(page);
    }
  });
}
