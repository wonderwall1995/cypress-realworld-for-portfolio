import { expect, Page, test } from "@playwright/test";
import { AutoTransferRunInfo } from "../api/run-auto-transfers";

/**
 * 공통 코드: 자동이체 화면(/auto-transfers)에서 자동이체 하나의 실행 내역 창을 열어, 주어진 실행이 빠짐없이 맞게 보이는지 확인하고 닫는다.
 * 실행마다 날짜, 금액, 완료 또는 실패가 보여야 한다. 실행이 없으면 "아직 실행한 내역이 없습니다"가 보여야 한다.
 */
export async function expectAutoTransferRunsOnScreen(
  page: Page,
  autoTransferId: string,
  runs: AutoTransferRunInfo[]
) {
  return test.step("[common] expectAutoTransferRunsOnScreen", async () => {
    await page.getByTestId(`auto-transfer-runs-${autoTransferId}`).click();
    await expect(page.getByTestId("auto-transfer-runs-dialog")).toBeVisible();
    if (runs.length === 0) {
      await expect(page.getByTestId("auto-transfer-runs-empty")).toBeVisible();
    }
    await expect(page.getByTestId("auto-transfer-runs-list").locator("li")).toHaveCount(
      runs.length
    );
    for (const { id, dueOn, amount, status } of runs) {
      await expect(page.getByTestId(`auto-transfer-run-${id}`)).toContainText(
        `${dueOn} · $${(amount / 100).toLocaleString("en-US")} · ${status === "completed" ? "완료" : "실패"}`
      );
    }
    await page.getByTestId("auto-transfer-runs-close").click();
    await expect(page.getByTestId("auto-transfer-runs-dialog")).toBeHidden();
  });
}
