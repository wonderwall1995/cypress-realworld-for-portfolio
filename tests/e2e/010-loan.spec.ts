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
import { expectProfileBalanceOnScreen } from "./common/expect-profile-balance-on-screen";
import { goToMain } from "./common/go-to-main";
import { fillLoan, takeLoan } from "./common/take-loan";
import { random } from "./fixture/random";

// 대출 상품: 이름, 한 번에 받을 수 있는 최대 금액(달러), 연 금리(0.01% 단위), 이 시험에서 고를 은행과 기간(개월). 앱의 값을 가져오지 않고 기대값으로 따로 적는다
const PRODUCTS = [
  {
    id: "mortgage",
    name: "주택담보대출",
    maxDollars: 500_000,
    annualRateBp: 380,
    bankName: "신환은행",
    termMonths: 12,
  },
  {
    id: "credit",
    name: "신용대출",
    maxDollars: 50_000,
    annualRateBp: 590,
    bankName: "하라은행",
    termMonths: 24,
  },
  {
    id: "sunshine",
    name: "햇살론",
    maxDollars: 15_000,
    annualRateBp: 890,
    bankName: "카카우뱅크",
    termMonths: 36,
  },
];

test("10. 대출: 세 상품의 대출이 고른 계좌에 입금되고, 한도를 벗어난 대출은 거절된다", async ({
  page,
}) => {
  // 준비: 계좌 두 개를 가진 사용자로 시작한다. 대출은 두 번째 계좌로만 받아서, 고른 계좌에 들어가는지 구별한다
  await goToMain(page, "loan");
  await createBankAccountsWithApi(page, 2);
  const [other, chosen] = await getBankAccounts(page);
  expect(await getMyLoansWithApi(page)).toEqual([]);
  await page.goto("/loans");
  await expect(page.getByTestId("loan-empty")).toBeVisible();

  let expectedCents = 0; // 고른 계좌에 있어야 할 금액
  let expectedLoans = 0; // 받은 대출의 수

  // 서버의 계좌 금액과 대출 수가 기대와 같다
  const expectServerState = async () => {
    const accounts = await getBankAccounts(page);
    expect(accounts.find((account) => account.id === chosen.id)!.balance).toBe(expectedCents);
    expect(accounts.find((account) => account.id === other.id)!.balance).toBe(0);
    expect((await getMyLoansWithApi(page)).length).toBe(expectedLoans);
  };

  for (const { id, name, maxDollars, annualRateBp, bankName, termMonths } of PRODUCTS) {
    const choice = { product: id, bankName, termMonths, accountId: chosen.id };
    // 1) 최소(1달러), 구간 안(무작위), 최대 금액의 대출을 받는다
    for (const dollars of [1, random(2, maxDollars - 1), maxDollars]) {
      await takeLoan(page, choice, dollars);
      expectedCents += dollars * 100;
      expectedLoans += 1;
      await expectServerState();

      // 서버 판정: 가장 최근 대출이 방금 받은 그 대출이다
      const [loan] = await getMyLoansWithApi(page);
      expect([loan.product, loan.bankAccountId, loan.amount, loan.annualRateBp]).toEqual([
        id,
        chosen.id,
        dollars * 100,
        annualRateBp,
      ]);
      // 서버 판정: 고른 은행과 기간의 대출 계좌가 생기고, 원금과 이자가 남은 상환액이다 (이자 금액 자체는 012가 시험한다)
      expect([loan.bankName, loan.termMonths]).toEqual([bankName, termMonths]);
      expect(loan.interest > 0).toBe(true);
      expect(loan.remaining).toBe(loan.amount + loan.interest);
      expect(/^\d{12}$/.test(loan.accountNumber)).toBe(true);
      // 화면 판정: 내 대출 목록에 상품 이름과 금액이 보이고, 사이드바 잔액이 늘었다
      await expect(page.getByTestId(`loan-title-${loan.id}`)).toHaveText(
        `${name} $${dollars.toLocaleString("en-US")}`
      );
      await expectProfileBalanceOnScreen(page, expectedCents);
    }

    // 2) 경계 바로 바깥(0달러, 최대 + 1달러)은 화면에서 버튼이 꺼지고 이유가 보인다
    for (const amountText of ["0", String(maxDollars + 1)]) {
      await fillLoan(page, choice, amountText);
      await expect(page.getByTestId("loan-submit")).toBeDisabled();
      await expect(page.getByTestId("loan-amount-help")).toContainText(
        `${maxDollars.toLocaleString("en-US")} 이하`
      );
    }

    // 3) 화면을 거치지 않고 서버에 직접 보내도 거절한다. 형식이 틀리면 422, 상품의 한도를 넘으면 400이다
    const answered: number[] = [];
    for (const amount of [-1, 0, 1.5, maxDollars + 1]) {
      const response = await page.request.post("/api/loans", {
        data: { product: id, bankName, termMonths, bankAccountId: chosen.id, amount },
      });
      answered.push(response.status());
    }
    expect(answered).toEqual([422, 422, 422, 400]);
    await expectServerState();
  }

  // 4) 없는 상품과 없는 은행(400), 고를 수 없는 기간(422)도 거절한다
  const valid = {
    product: "credit",
    bankName: "신환은행",
    termMonths: 12,
    bankAccountId: chosen.id,
    amount: 1,
  };
  const refused: number[] = [];
  for (const wrong of [{ product: "car" }, { bankName: "없는은행" }, { termMonths: 13 }]) {
    const response = await page.request.post("/api/loans", { data: { ...valid, ...wrong } });
    refused.push(response.status());
  }
  expect(refused).toEqual([400, 400, 422]);
  await expectServerState();

  // 5) 프로필 잔액은 계좌 금액의 합이고, 이 시험이 받은 대출의 합과 같다
  expect(await expectProfileBalanceIsAccountSumWithApi(page)).toBe(expectedCents);

  // 정리: 이 시험이 만든 계좌를 API로 완전히 지운다 (대출 기록은 이 계정에만 남는다)
  await hardDeleteBankAccountsWithApi(page);
});
