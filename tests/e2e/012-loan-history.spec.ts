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
import { deposit } from "./common/deposit";
import { getBankAccounts } from "./api/get-bank-accounts";
import { getLoanRepaymentsWithApi } from "./api/get-loan-repayments";
import { getMyLoansWithApi } from "./api/get-my-loans";
import { hardDeleteBankAccountsWithApi } from "./api/hard-delete-bank-accounts";
import { takeLoanWithApi } from "./api/take-loan";
import { expectRepaymentHistoryOnScreen } from "./common/expect-repayment-history-on-screen";
import { goToMain } from "./common/go-to-main";
import { repayLoan } from "./common/repay-loan";
import { fillLoan } from "./common/take-loan";

// 이자는 원금 × 연 금리 × 기간이고 1달러 단위로 올린다. 기대값은 앱의 계산을 쓰지 않고 손으로 계산해 적는다
const INTERESTS = [
  { product: "mortgage", dollars: 100_000, termMonths: 12, interest: "$3,800", total: "$103,800" },
  { product: "credit", dollars: 1000, termMonths: 24, interest: "$118", total: "$1,118" },
  { product: "sunshine", dollars: 500, termMonths: 36, interest: "$134", total: "$634" }, // 133.5달러를 올린다
];

// 신용대출 1,000달러, 12개월: 이자 59달러. 이자를 먼저 갚고, 그다음 원금을 갚는다 (단위: 달러)
const REPAYMENTS = [
  { amount: 30, interest: 30, principal: 0, remainingAfter: 1029 }, // 이자의 일부
  { amount: 40, interest: 29, principal: 11, remainingAfter: 989 }, // 남은 이자와 원금의 일부
  { amount: 989, interest: 0, principal: 989, remainingAfter: 0 }, // 남은 원금 전부
];

// 번호 12는 임시다
test("12. 대출 이자와 상환 내역: 이자는 기간대로 정해지고, 갚은 기록은 원금과 이자로 나뉘어 남는다", async ({
  page,
}) => {
  await goToMain(page, "loan-history");
  await createBankAccountsWithApi(page, 1);
  const [account] = await getBankAccounts(page);

  // 1) 대출을 받기 전에, 금액 칸 아래에 이자와 갚을 총액이 보인다
  for (const { product, dollars, termMonths, interest, total } of INTERESTS) {
    const choice = { product, bankName: "우리들은행", termMonths, accountId: account.id };
    await fillLoan(page, choice, String(dollars));
    await expect(page.getByTestId("loan-amount-help")).toHaveText(
      `이자 ${interest} · 갚을 총액 ${total}`
    );
  }

  // 2) 준비: 대출 두 건을 API로 받는다. 이자까지 갚으려면 대출금만으로는 모자라므로 화면에서 100달러를 입금한다
  const input = { product: "credit", bankName: "우리들은행", termMonths: 12, amount: 1000 };
  const untouched = await takeLoanWithApi(page, { ...input, bankAccountId: account.id, amount: 1 });
  const loan = await takeLoanWithApi(page, { ...input, bankAccountId: account.id });
  expect([loan.interest, loan.remaining]).toEqual([5900, 105900]);
  await page.goto("/loans");
  await deposit(page, account.id, 100);

  // 3) 갚기 전에는 내역이 비어 있다
  expect(await getLoanRepaymentsWithApi(page, loan.id)).toEqual([]);
  await expectRepaymentHistoryOnScreen(page, loan.id, []);

  // 4) 화면에서 세 번에 나눠 갚는다
  for (const { amount } of REPAYMENTS) {
    await repayLoan(page, loan.id, account.id, amount);
  }
  await expect(page.getByTestId(`loan-remaining-${loan.id}`)).toHaveText("상환 완료");

  // 5) 서버 판정: 세 건이 최근 것부터 원금과 이자로 나뉘어 남았다. 다 갚은 대출의 내역도 남는다
  const history = await getLoanRepaymentsWithApi(page, loan.id);
  expect(history.map((r) => [r.amount, r.interest, r.principal, r.remainingAfter])).toEqual(
    [...REPAYMENTS]
      .reverse()
      .map((r) => [r.amount * 100, r.interest * 100, r.principal * 100, r.remainingAfter * 100])
  );

  // 6) 화면 판정: 내역 창에 같은 세 건이 보이고, 갚지 않은 대출의 내역은 비어 있다
  await expectRepaymentHistoryOnScreen(page, loan.id, history);
  await expectRepaymentHistoryOnScreen(page, untouched.id, []);

  // 7) 없는 대출의 내역은 열리지 않는다 (계좌 id는 형식만 맞고 대출이 아니다)
  const missing = await page.request.get(`/api/loans/${account.id}/repayments`);
  expect(missing.status()).toBe(404);
  expect((await getMyLoansWithApi(page)).length).toBe(2);

  // 정리: 이 시험이 만든 계좌를 API로 완전히 지운다 (대출 기록은 이 계정에만 남는다)
  await hardDeleteBankAccountsWithApi(page);
});
