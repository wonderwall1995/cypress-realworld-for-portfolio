import { expect, Page, test } from "@playwright/test";

/**
 * 공통 코드: 대출 화면(/loans)에서 대출 하나의 상환 창을 열고 출금할 계좌를 고른다.
 * 상환 창은 열려 있는 채로 남는다. (금액을 쓰는 것은 부른 쪽의 일이다)
 */
export async function openRepayLoan(page: Page, loanId: string, accountId: string) {
  return test.step("[common] openRepayLoan", async () => {
    await page.getByTestId(`loan-repay-${loanId}`).click();
    await expect(page.getByTestId("loan-repay-dialog")).toBeVisible();
    await page.getByTestId("loan-repay-account").click();
    await page.getByTestId(`loan-repay-account-${accountId}`).click();
  });
}

/**
 * 공통 코드: 대출 하나를 갚는다 (금액은 달러, 정수).
 * 서버가 승인해야 창이 닫히므로, 창이 닫히는 것으로 성공을 판정한다.
 */
export async function repayLoan(page: Page, loanId: string, accountId: string, dollars: number) {
  return test.step("[common] repayLoan", async () => {
    await openRepayLoan(page, loanId, accountId);
    await page.getByTestId("loan-repay-amount-input").fill(String(dollars));
    await page.getByTestId("loan-repay-submit").click();
    await expect(page.getByTestId("loan-repay-dialog")).toBeHidden();
  });
}
