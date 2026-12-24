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
import { createBankAccountsWithApi } from "./api/create-bank-accounts";
import { expectProfileBalanceIsAccountSumWithApi } from "./api/expect-profile-balance";
import { getBankAccounts } from "./api/get-bank-accounts";
import { getMyLoansWithApi } from "./api/get-my-loans";
import { hardDeleteBankAccountsWithApi } from "./api/hard-delete-bank-accounts";
import { repayLoanWithApi } from "./api/repay-loan";
import { takeLoanWithApi } from "./api/take-loan";
import { expectLoanAccountOnScreen } from "./common/expect-loan-account-on-screen";
import { expectProfileBalanceOnScreen } from "./common/expect-profile-balance-on-screen";
import { goToMain } from "./common/go-to-main";
import { openRepayLoan, repayLoan } from "./common/repay-loan";
import { random } from "./fixture/random";

const LOAN_DOLLARS = 1000; // 갚아 나갈 대출
const LOAN_OWED = 1059; // 이자 59달러를 더한 금액 (연 5.9%, 12개월)
const OTHER_DOLLARS = 500; // 건드리지 않는 대출. 상환이 고른 대출에만 적용되는지 본다
const OTHER_OWED = 545; // 이자 45달러를 더한 금액 (연 8.9%, 12개월, 1달러 단위로 올림)

// 번호 11은 임시다
test("11. 대출 상환: 대출 계좌는 다 갚을 때까지 남은 금액을 보여 주고, 잘못된 상환은 거절된다", async ({
  page,
}) => {
  // 준비 (API): 대출금이 든 계좌와 빈 계좌, 은행이 다른 대출 두 건. 대출 받기 자체는 010이 시험한다
  await goToMain(page, "loan-repayment");
  await createBankAccountsWithApi(page, 2);
  const [rich, empty] = await getBankAccounts(page);
  const other = await takeLoanWithApi(page, {
    product: "sunshine",
    bankName: "카카우뱅크",
    termMonths: 12,
    bankAccountId: rich.id,
    amount: OTHER_DOLLARS,
  });
  const loan = await takeLoanWithApi(page, {
    product: "credit",
    bankName: "신환은행",
    termMonths: 12,
    bankAccountId: rich.id,
    amount: LOAN_DOLLARS,
  });
  await page.reload(); // API로 받은 대출금을 사이드바가 다시 읽게 한다
  await page.goto("/loans");

  let owed = LOAN_OWED; // 남아 있어야 할 상환액(달러)
  let balance = LOAN_DOLLARS + OTHER_DOLLARS; // 갚는 계좌에 있어야 할 금액(달러)

  // 남은 상환액과 계좌 금액이 기대와 같은지 화면과 서버에서 본다. 다른 대출은 그대로여야 한다
  const expectState = async () => {
    await expectLoanAccountOnScreen(page, loan, owed * 100);
    await expectLoanAccountOnScreen(page, other, OTHER_OWED * 100);
    await expectProfileBalanceOnScreen(page, balance * 100);

    const loans = await getMyLoansWithApi(page);
    expect(loans.find(({ id }) => id === loan.id)!.remaining).toBe(owed * 100);
    expect(loans.find(({ id }) => id === other.id)!.remaining).toBe(OTHER_OWED * 100);
    expect(await expectProfileBalanceIsAccountSumWithApi(page)).toBe(balance * 100);
  };
  await expectState();

  // 1) 나눠서 갚는다: 최소(1달러)와 구간 안의 금액(무작위)
  for (const dollars of [1, random(2, 500)]) {
    await repayLoan(page, loan.id, rich.id, dollars);
    owed -= dollars;
    balance -= dollars;
    await expectState();
  }

  // 2) 경계 바로 바깥(0달러, 남은 금액 + 1달러)은 화면에서 버튼이 꺼지고 이유가 보인다
  await openRepayLoan(page, loan.id, rich.id);
  for (const amountText of ["0", String(owed + 1)]) {
    await page.getByTestId("loan-repay-amount-input").fill(amountText);
    await expect(page.getByTestId("loan-repay-submit")).toBeDisabled();
    await expect(page.getByTestId("loan-repay-dialog")).toContainText("1 이상");
  }
  await page.getByTestId("loan-repay-cancel").click();
  await expect(page.getByTestId("loan-repay-dialog")).toBeHidden();

  // 3) 잔액이 없는 계좌로 갚으면 서버가 거절하고, 창 안에 이유가 보인다
  await openRepayLoan(page, loan.id, empty.id);
  await page.getByTestId("loan-repay-amount-input").fill("1");
  await page.getByTestId("loan-repay-submit").click();
  await expect(page.getByTestId("loan-repay-error")).toHaveText("선택한 계좌의 잔액이 부족합니다");
  await page.getByTestId("loan-repay-cancel").click();
  await expect(page.getByTestId("loan-repay-dialog")).toBeHidden();

  // 4) 화면을 거치지 않고 서버에 직접 보내도 거절한다. 형식이 틀리면 422, 남은 금액을 넘으면 400이다
  const answered: number[] = [];
  for (const amount of [-1, 0, 1.5, owed + 1]) {
    answered.push(await repayLoanWithApi(page, loan.id, rich.id, amount));
  }
  expect(answered).toEqual([422, 422, 422, 400]);
  await expectState();

  // 5) 남은 금액을 모두 갚으면 "상환 완료"가 되고, 상환 버튼이 사라지며, 더 갚을 수 없다
  await repayLoan(page, loan.id, rich.id, owed);
  balance -= owed;
  owed = 0;
  await expectState();
  await expect(page.getByTestId(`loan-repay-${loan.id}`)).toBeHidden();
  expect(await repayLoanWithApi(page, loan.id, rich.id, 1)).toBe(400);
  await expectState();

  // 정리: 이 시험이 만든 계좌를 API로 완전히 지운다 (대출 기록은 이 계정에만 남는다)
  await hardDeleteBankAccountsWithApi(page);
});
