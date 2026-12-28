import { expect, Page, test } from "@playwright/test";

/**
 * 공통 코드: 대출 화면(/loans)에 대출 계좌의 은행, 계좌 번호, 남은 상환액(센트)이 맞게 보이는지 확인한다.
 * 남은 상환액이 0이면 "상환 완료"가 보여야 한다.
 */
export async function expectLoanAccountOnScreen(
  page: Page,
  loan: { id: string; bankName: string; accountNumber: string },
  remainingCents: number
) {
  return test.step("[common] expectLoanAccountOnScreen", async () => {
    await expect(page.getByTestId(`loan-account-info-${loan.id}`)).toContainText(
      `${loan.bankName} ${loan.accountNumber}`
    );
    await expect(page.getByTestId(`loan-remaining-${loan.id}`)).toHaveText(
      remainingCents === 0
        ? "상환 완료"
        : `남은 상환액 $${(remainingCents / 100).toLocaleString("en-US")}`
    );
  });
}
