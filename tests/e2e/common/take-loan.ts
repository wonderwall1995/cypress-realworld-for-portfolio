import { expect, Page, test } from "@playwright/test";

/** 대출 화면에서 고르는 것. accountId는 대출금을 받을 내 은행 계좌다 */
export interface LoanChoice {
  product: string;
  bankName: string;
  termMonths: number;
  accountId: string;
}

/**
 * 공통 코드: 대출 화면을 새로 열고 상품, 대출 은행, 기간, 입금받을 계좌, 금액(달러)을 채운다.
 * 대출 받기 버튼은 누르지 않는다. (누르는 것은 부른 쪽의 일이다)
 */
export async function fillLoan(page: Page, choice: LoanChoice, amountText: string) {
  return test.step("[common] fillLoan", async () => {
    await page.goto("/loans");
    await page.getByTestId("loan-product").click();
    await page.getByTestId(`loan-product-${choice.product}`).click();
    await page.getByTestId("loan-bank").click();
    await page.getByTestId(`loan-bank-${choice.bankName}`).click();
    await page.getByTestId("loan-term").click();
    await page.getByTestId(`loan-term-${choice.termMonths}`).click();
    await page.getByTestId("loan-account").click();
    await page.getByTestId(`loan-account-${choice.accountId}`).click();
    await page.getByTestId("loan-amount-input").fill(amountText);
  });
}

/**
 * 공통 코드: 대출 화면에서 대출을 받는다 (금액은 달러, 정수).
 * 서버가 승인해야 완료 안내가 나오므로, 그 안내로 성공을 판정한다.
 */
export async function takeLoan(page: Page, choice: LoanChoice, dollars: number) {
  return test.step("[common] takeLoan", async () => {
    await fillLoan(page, choice, String(dollars));
    await page.getByTestId("loan-submit").click();
    await expect(page.getByTestId("loan-done")).toBeVisible();
  });
}
