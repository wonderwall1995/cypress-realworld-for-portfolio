import { expect, Page, test } from "@playwright/test";
import { RepaymentInfo } from "../api/get-loan-repayments";

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US")}`;

/**
 * 공통 코드: 대출 화면(/loans)에서 대출 하나의 상환 내역 창을 열어, 주어진 상환이 빠짐없이 맞게 보이는지 확인하고 닫는다.
 * 금액은 센트로 받는다. 상환이 하나도 없으면 "상환한 내역이 없습니다"가 보여야 한다.
 */
export async function expectRepaymentHistoryOnScreen(
  page: Page,
  loanId: string,
  repayments: RepaymentInfo[]
) {
  return test.step("[common] expectRepaymentHistoryOnScreen", async () => {
    await page.getByTestId(`loan-history-${loanId}`).click();
    await expect(page.getByTestId("loan-history-dialog")).toBeVisible();
    if (repayments.length === 0) {
      await expect(page.getByTestId("loan-history-empty")).toBeVisible();
    }
    await expect(page.getByTestId("loan-history-list").locator("li")).toHaveCount(
      repayments.length
    );
    for (const { id, amount, principal, interest, remainingAfter } of repayments) {
      const item = page.getByTestId(`loan-history-item-${id}`);
      await expect(item).toContainText(
        `${money(amount)} (원금 ${money(principal)}, 이자 ${money(interest)})`
      );
      await expect(item).toContainText(`남은 상환액 ${money(remainingAfter)}`);
    }
    await page.getByTestId("loan-history-close").click();
    await expect(page.getByTestId("loan-history-dialog")).toBeHidden();
  });
}
