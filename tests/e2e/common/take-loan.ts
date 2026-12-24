import { expect, Page, test } from "@playwright/test";

/**
 * 공통 코드: 대출 화면을 새로 열고 상품, 대출 은행, 입금받을 계좌, 금액(달러)을 채운다.
 * 대출 받기 버튼은 누르지 않는다. (누르는 것은 부른 쪽의 일이다)
 */
export async function fillLoan(
  page: Page,
  product: string,
  bankName: string,
  accountId: string,
  amountText: string
) {
  return test.step("[common] fillLoan", async () => {
    await page.goto("/loans");
    await page.getByTestId("loan-product").click();
    await page.getByTestId(`loan-product-${product}`).click();
    await page.getByTestId("loan-bank").click();
    await page.getByTestId(`loan-bank-${bankName}`).click();
    await page.getByTestId("loan-account").click();
    await page.getByTestId(`loan-account-${accountId}`).click();
    await page.getByTestId("loan-amount-input").fill(amountText);
  });
}

/**
 * 공통 코드: 대출 화면에서 대출을 받는다 (금액은 달러, 정수).
 * 서버가 승인해야 완료 안내가 나오므로, 그 안내로 성공을 판정한다.
 */
export async function takeLoan(
  page: Page,
  product: string,
  bankName: string,
  accountId: string,
  dollars: number
) {
  return test.step("[common] takeLoan", async () => {
    await fillLoan(page, product, bankName, accountId, String(dollars));
    await page.getByTestId("loan-submit").click();
    await expect(page.getByTestId("loan-done")).toBeVisible();
  });
}
