/**
 * ===== 테스트 코드 공통 머리말 =====
 * 원본은 testcode.template.ts 이다. 모든 *.spec.ts 의 맨 위에 이 글을 똑같이 둔다. 고칠 때는 원본과 모든 사본을 함께 고친다.
 *
 * [세팅]
 * - 도구: Playwright (TypeScript). 설정은 playwright.config.ts 에 있다.
 * - 파일 이름: NNN-이름.spec.ts. 번호는 읽는 순서일 뿐, 실행 순서를 약속하지 않는다.
 * - 제한 시간: 테스트 하나에 3분 (playwright.config.ts 의 기본값).
 * - 서버: 테스트 전에 웹(Vite)과 API(Express)가 떠 있어야 한다. 이미 떠 있으면 그 서버를 쓴다.
 * - 폴더: common/ 은 화면 동작 묶음, api/ 는 API 도구, fixture/ 는 테스트에 쓰는 값을 만드는 도구다. 만드는 법은 [도구 약속]을 따른다.
 *
 * [의도: 주요 테스트 코드 별 생성 목적]
 * - 테스트 파일 하나는 목적 하나를 가진다. 그 목적을 test() 의 제목에 한 줄로 쓴다.
 * - 파일은 서로 독립이다. 다른 파일의 결과나 실행 순서에 기대지 않는다. 그래서 파일들을 병렬로 돌릴 수 있어야 한다.
 * - 공통 준비(로그인 등)는 common/ 코드로 한다. 그 기능 자체의 시험은 그 기능의 파일 하나만 맡는다. (예: 회원가입은 000-auth 만 시험한다)
 *
 * [설계 공통]
 * - 시작: goToMain 으로 자기 계정을 준비하고 Main 에서 시작한다. 시험에 필요한 데이터는 자기가 만든다.
 * - 판정: 한 동작을 화면(UI expect)과 서버(API expect) 두 곳에서 본다. 둘 다 맞아야 통과한다.
 * - 속도: 소량은 화면으로 한다. 대량(연속 생성, 연속 삭제)은 API로 하고, 화면은 그 결과를 읽을 수 있는지만 본다.
 * - 삭제: 앱의 화면 삭제는 숨김(soft delete)이다. 있음/없음은 visible 을 생각해서 본다. 완전 삭제는 API 도구로 한다.
 * - 값: 입력 값은 무작위로 만든다. 경계값은 따로 정해서 시험한다.
 * - 실패: 도구는 자기 동작이 됐는지 스스로 확인하므로, 실패한 줄이 곧 원인 지점이다.
 *
 * [도구 약속] (api/, common/, fixture/ 에 도구를 만들 때 지킨다. 기존 도구는 손볼 때 맞춘다)
 * - 받는 것: 첫 번째 인자는 언제나 page 다. API 요청은 page.request 로 보낸다. 따로 떨어진 request 는 쓰지 않는다.
 * - 판정: 동작 도구(만들기, 지우기, 입금 등)는 그 동작이 됐는지만 확인한다. 그 밖의 판정은 이름이 expect 로 시작하는 도구나 spec 의 expect 줄에 둔다.
 * - 돌려주는 것: 만드는 도구는 만든 것(id 포함)을, 읽는 도구는 읽은 값을 돌려준다. 값이 여럿이면 순서가 아니라 이름 붙은 묶음({ A, B, C })으로 돌려준다.
 * - 이름: 동사로 시작한다(create, get, delete, expect 등). API 도구는 끝에 WithApi, 화면 판정 도구는 끝에 OnScreen 을 붙인다. 화면 동작 도구는 붙이지 않는다.
 * - 단계: 도구의 몸체를 test.step("[종류] 도구 이름", ...) 으로 감싼다. 종류는 common, api, fixture 중 하나다. 기록기가 이 단계로 도구별 성공/실패를 모은다.
 * - 예외: 값만 만드는 함수(fixture/ 의 random 등)는 page 를 받지 않고 단계로 감싸지 않는다.
 * ===== 공통 머리말 끝 =====
 */

import { test, expect } from "@playwright/test";
import { createAutoTransferWithApi } from "./api/create-auto-transfer";
import { createUsersWithApi } from "./api/create-users";
import { expectProfileBalanceIsAccountSumWithApi } from "./api/expect-profile-balance";
import { AutoTransferInfo, getAutoTransfersWithApi } from "./api/get-auto-transfers";
import { getMyBalanceWithApi } from "./api/get-my-balance";
import { getMyLoansWithApi } from "./api/get-my-loans";
import { getMyTransactionsWithApi } from "./api/get-my-transactions";
import { hardDeleteBankAccountsWithApi } from "./api/hard-delete-bank-accounts";
import { loginWithApi } from "./api/login";
import { runAutoTransfersWithApi } from "./api/run-auto-transfers";
import { takeLoanWithApi } from "./api/take-loan";
import { cancelAutoTransfer, confirmAutoTransfer, fillAutoTransfer } from "./common/auto-transfer";
import { expectAutoTransferRunsOnScreen } from "./common/expect-auto-transfer-runs-on-screen";
import { expectProfileBalanceOnScreen } from "./common/expect-profile-balance-on-screen";
import { signIn } from "./common/signin";

const START_DOLLARS = 1000; // 두 사람이 처음에 각자 계좌에 가진 돈
const MONTHLY_DOLLARS = 100;

// 하루 전 날짜 (YYYY-MM-DD)
const dayBefore = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// 번호 13은 임시다
test("13. 자동이체: 정한 날에 한 번만 보내고, 실패는 이유를 남기며, 해지하거나 대출을 다 갚으면 멈춘다", async ({
  page,
}) => {
  // 준비 (API): 받는 사람 B를 먼저, 보내는 사람 A를 나중에 만든다. 그다음 A가 화면에서 로그인한다
  const { A, B } = await createUsersWithApi(page, ["B", "A"], START_DOLLARS, "auto-transfer");
  await page.goto("/signin");
  await signIn(page, A.user);
  await expect(page).toHaveURL("/");

  const find = async (id: string): Promise<AutoTransferInfo> =>
    (await getAutoTransfersWithApi(page)).find((auto) => auto.id === id)!;

  // 1) 등록: 금액이 0이면 버튼이 꺼지고, 비밀번호가 틀리면 등록되지 않는다
  await fillAutoTransfer(page, B.user, { amountText: "0", dayOfMonth: 31, memo: "월세" });
  await expect(page.getByTestId("auto-transfer-submit")).toBeDisabled();
  await page.getByTestId("auto-transfer-amount-input").fill(String(MONTHLY_DOLLARS));
  await confirmAutoTransfer(page, `${A.user.password}x`);
  await expect(page.getByTestId("auto-transfer-confirm-error")).toHaveText(
    "비밀번호가 맞지 않습니다"
  );
  expect(await getAutoTransfersWithApi(page)).toEqual([]);

  //    맞는 비밀번호로 등록하면 목록에 다음 실행일이 보인다. 등록만으로는 돈이 나가지 않는다
  await page.getByTestId("auto-transfer-confirm-password").fill(A.user.password);
  await page.getByTestId("auto-transfer-confirm-confirm").click();
  await expect(page.getByTestId("auto-transfer-done")).toBeVisible();
  const [monthly] = await getAutoTransfersWithApi(page);
  expect([monthly.amount, monthly.dayOfMonth, monthly.status]).toEqual([
    MONTHLY_DOLLARS * 100,
    31,
    "active",
  ]);
  await expect(page.getByTestId(`auto-transfer-status-${monthly.id}`)).toHaveText(
    `다음 실행일 ${monthly.nextRunOn}`
  );
  await expectAutoTransferRunsOnScreen(page, monthly.id, []);
  expect(await getMyBalanceWithApi(page)).toBe(START_DOLLARS * 100);

  // 2) 실행일: 하루 전에는 실행되지 않고, 그날 한 번 실행되고, 같은 날 다시 확인해도 또 보내지 않는다
  const firstDay = monthly.nextRunOn!;
  expect(await runAutoTransfersWithApi(page, dayBefore(firstDay))).toEqual([]);
  const firstRuns = await runAutoTransfersWithApi(page, firstDay);
  expect(firstRuns.map((run) => [run.dueOn, run.status, run.amount])).toEqual([
    [firstDay, "completed", MONTHLY_DOLLARS * 100],
  ]);
  expect(await runAutoTransfersWithApi(page, firstDay)).toEqual([]);
  let balance = START_DOLLARS - MONTHLY_DOLLARS; // A의 계좌에 있어야 할 금액(달러)

  //    서버 판정: B에게 보낸 거래가 생겼고, 다음 실행일은 그 뒤의 날이다
  const sent = (await getMyTransactionsWithApi(page)).filter((t) => t.senderId === A.user.id);
  expect(sent.map((t) => [t.receiverId, t.amount])).toEqual([[B.user.id, MONTHLY_DOLLARS * 100]]);
  const secondDay = (await find(monthly.id)).nextRunOn!;
  expect(secondDay > firstDay).toBe(true);
  //    화면 판정: 사이드바 잔액이 줄고, 내역에 완료가 보인다
  await page.reload();
  await page.goto("/auto-transfers");
  await expectProfileBalanceOnScreen(page, balance * 100);
  await expectAutoTransferRunsOnScreen(page, monthly.id, firstRuns);

  // 3) 해지: 다음 실행일이 돼도 보내지 않는다
  await cancelAutoTransfer(page, monthly.id);
  expect(await runAutoTransfersWithApi(page, secondDay)).toEqual([]);
  expect((await find(monthly.id)).nextRunOn).toBe(null);

  // 4) 잔액 부족: 돈은 그대로이고 실패가 이유와 함께 남으며, 다음 달에 다시 시도한다
  const base = {
    kind: "transfer" as const,
    fromAccountId: A.account.id,
    receiverId: B.user.id,
    toAccountId: B.account.id,
    dayOfMonth: 1,
    password: A.user.password,
  };
  const tooMuch = await createAutoTransferWithApi(page, { ...base, amount: START_DOLLARS + 1 });
  expect(tooMuch.status).toBe(201);
  const failDay = (await find(tooMuch.id!)).nextRunOn!;
  const failed = await runAutoTransfersWithApi(page, failDay);
  expect(failed.map((run) => run.status)).toEqual(["failed"]);
  expect(await getMyBalanceWithApi(page)).toBe(balance * 100);
  const retry = await find(tooMuch.id!);
  expect(retry.status).toBe("active");
  expect(retry.nextRunOn! > failDay).toBe(true);
  await page.goto("/");
  await page.goto("/auto-transfers");
  await expectAutoTransferRunsOnScreen(page, tooMuch.id!, failed);
  await page.getByTestId(`auto-transfer-runs-${tooMuch.id}`).click();
  await expect(page.getByTestId(`auto-transfer-run-${failed[0].id}`)).toContainText(
    "선택한 계좌의 잔액이 부족합니다"
  );
  await page.getByTestId("auto-transfer-runs-close").click();
  await expect(page.getByTestId("auto-transfer-runs-dialog")).toBeHidden();
  await cancelAutoTransfer(page, tooMuch.id!);

  // 5) 대출 상환: 1,059달러(이자 59달러 포함)를 매월 500달러씩 갚으면 세 번째에 남은 59달러만 내고 끝난다
  const loan = await takeLoanWithApi(page, {
    product: "credit",
    bankName: "하라은행",
    termMonths: 12,
    bankAccountId: A.account.id,
    amount: 1000,
  });
  balance += 1000 - 1059;
  const repaying = await createAutoTransferWithApi(page, {
    kind: "loan",
    fromAccountId: A.account.id,
    loanId: loan.id,
    amount: 500,
    dayOfMonth: 15,
    password: A.user.password,
  });
  expect(repaying.status).toBe(201);
  const paid: number[] = [];
  for (let month = 1; month <= 3; month += 1) {
    const { nextRunOn } = await find(repaying.id!);
    paid.push(...(await runAutoTransfersWithApi(page, nextRunOn!)).map((run) => run.amount));
  }
  expect(paid).toEqual([50000, 50000, 5900]);
  expect((await getMyLoansWithApi(page))[0].remaining).toBe(0);
  expect((await find(repaying.id!)).status).toBe("finished");
  await page.reload();
  await expect(page.getByTestId(`auto-transfer-status-${repaying.id}`)).toHaveText("상환 완료");
  expect(await expectProfileBalanceIsAccountSumWithApi(page)).toBe(balance * 100);
  await expectProfileBalanceOnScreen(page, balance * 100);

  // 6) 화면을 거치지 않고 서버에 직접 보내도 거절한다: 틀린 형식 422, 틀린 비밀번호와 남의 계좌 403, 다 갚은 대출 400
  const refused: number[] = [];
  for (const wrong of [
    { amount: 0 },
    { dayOfMonth: 0 },
    { dayOfMonth: 32 },
    { password: `${A.user.password}x` },
    { fromAccountId: B.account.id },
    { kind: "loan" as const, loanId: loan.id },
  ]) {
    refused.push((await createAutoTransferWithApi(page, { ...base, amount: 1, ...wrong })).status);
  }
  expect(refused).toEqual([422, 422, 422, 403, 403, 400]);
  expect((await getAutoTransfersWithApi(page)).length).toBe(3);

  // 정리: A의 계좌를 지우고, B로 로그인해 받은 돈이 정확한지 본 뒤 B의 계좌도 지운다
  await hardDeleteBankAccountsWithApi(page);
  await loginWithApi(page, B.user);
  expect(await getMyBalanceWithApi(page)).toBe((START_DOLLARS + MONTHLY_DOLLARS) * 100);
  await hardDeleteBankAccountsWithApi(page);
});
